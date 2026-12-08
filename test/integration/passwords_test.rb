require "test_helper"

# This instance sends no email, so there's no emailed reset. A signed-in user
# changes their own password; someone locked out follows a link an admin made.
class PasswordsTest < ActionDispatch::IntegrationTest
  PASSWORD = "password123"
  NEW_PASSWORD = "brand-new-pass"

  def make_user(admin: false, activated: true)
    u = User.create!(email_address: "u#{SecureRandom.hex(4)}@example.com", password: PASSWORD, admin: admin)
    u.activate if activated
    u
  end

  def sign_in(user, password = PASSWORD)
    post session_path, params: { email_address: user.email_address, password: password }
  end

  def signed_in_as?(user)
    get root_path
    response.body.include?(user.email_address)
  end

  def claim(token)
    post claim_recovery_path, params: { token: token }
    follow_redirect!
  end

  # ── changing your own password ─────────────────────────────────────────

  test "a signed-in user changes their password with the current one" do
    u = make_user
    sign_in u
    get account_password_path
    assert_response :success

    patch account_password_path, params: { password_challenge: PASSWORD, password: NEW_PASSWORD, password_confirmation: NEW_PASSWORD }
    assert_redirected_to account_path
    assert u.reload.authenticate(NEW_PASSWORD)
    assert signed_in_as?(u), "this session stays signed in"
  end

  test "a wrong current password, a mismatch, or a blank one changes nothing" do
    u = make_user
    sign_in u
    before = u.password_digest
    [ { password_challenge: "wrong-one!", password: NEW_PASSWORD, password_confirmation: NEW_PASSWORD },
      { password_challenge: PASSWORD, password: NEW_PASSWORD, password_confirmation: "different!" },
      { password_challenge: PASSWORD, password: "", password_confirmation: "" },
      { password_challenge: PASSWORD, password: "short", password_confirmation: "short" } ].each do |params|
      patch account_password_path, params: params
      assert_response :unprocessable_entity
    end
    assert_equal before, u.reload.password_digest
  end

  test "changing your password signs out your other sessions" do
    u = make_user
    sign_in u
    other = u.sessions.create!
    patch account_password_path, params: { password_challenge: PASSWORD, password: NEW_PASSWORD, password_confirmation: NEW_PASSWORD }
    assert_not Session.exists?(other.id)
    assert_equal 1, u.sessions.count
  end

  test "signed out, the change page asks you to sign in" do
    get account_password_path
    assert_redirected_to new_session_path
  end

  # ── an admin's reset link ──────────────────────────────────────────────

  test "an admin makes a reset link, and its owner sets a new password with it" do
    admin = make_user(admin: true)
    u = make_user
    sign_in admin
    post user_recovery_link_path(u)
    follow_redirect!
    link = recover_password_url(anchor: "")
    assert_match link, response.body
    token = response.body[/#{Regexp.escape(link)}([^"]+)/, 1]
    assert_equal u, User.find_by_token_for(:recovery, CGI.unescapeHTML(token))

    delete session_path
    get recover_password_path
    assert_match "Opening your reset link", response.body
    claim CGI.unescapeHTML(token)
    assert_match "Choose a new password", response.body

    patch recover_password_path, params: { password: NEW_PASSWORD, password_confirmation: NEW_PASSWORD }
    assert_redirected_to root_path
    assert signed_in_as?(u)
    assert_nil u.reload.recovery_issued_at

    delete session_path
    sign_in u, NEW_PASSWORD
    assert signed_in_as?(u)
  end

  test "a reset link works once, and not after it's cancelled, replaced or a day old" do
    u = make_user
    u.issue_recovery!
    first = u.recovery_token

    u.issue_recovery!
    claim first
    assert_response :not_found, "replaced"

    second = u.reload.recovery_token
    u.cancel_recovery!
    claim second
    assert_response :not_found, "cancelled"

    u.issue_recovery!
    stale = u.reload.recovery_token
    travel (User::RECOVERY_LIFETIME + 1.hour) do
      claim stale
      assert_response :not_found, "expired"
    end

    u.issue_recovery!
    used = u.reload.recovery_token
    claim used
    patch recover_password_path, params: { password: NEW_PASSWORD, password_confirmation: NEW_PASSWORD }
    delete session_path
    claim used
    assert_response :not_found, "used"
  end

  test "using a reset link signs the account out everywhere else" do
    u = make_user
    old = u.sessions.create!
    u.issue_recovery!
    claim u.recovery_token
    patch recover_password_path, params: { password: NEW_PASSWORD, password_confirmation: NEW_PASSWORD }
    assert_not Session.exists?(old.id)
  end

  test "a bad new password keeps the form and the link" do
    u = make_user
    u.issue_recovery!
    claim u.recovery_token
    patch recover_password_path, params: { password: "short", password_confirmation: "short" }
    assert_response :unprocessable_entity
    assert u.reload.recovery_pending?
    assert u.authenticate(PASSWORD)
  end

  test "only admins see users or make and cancel reset links" do
    basic = make_user
    other = make_user
    sign_in basic
    get users_path
    assert_redirected_to root_path
    post user_recovery_link_path(other)
    assert_redirected_to root_path
    assert_nil other.reload.recovery_issued_at
    other.issue_recovery!
    delete user_recovery_link_path(other)
    assert other.reload.recovery_pending?
  end

  test "no reset link for an account that isn't active" do
    admin = make_user(admin: true)
    waiting = make_user(activated: false)
    sign_in admin
    post user_recovery_link_path(waiting)
    assert_response :not_found
    assert_nil waiting.reload.recovery_issued_at
  end

  test "there is no emailed reset any more" do
    get "/passwords/new"
    assert_response :not_found
    get new_session_path
    assert_match "Ask an administrator", response.body
  end
end

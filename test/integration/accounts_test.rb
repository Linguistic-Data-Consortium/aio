require "test_helper"

# Signing in and out, the activated flag that gates it, and the absence of a
# sign-up: accounts are by invitation only (invites_test.rb).
class AccountsTest < ActionDispatch::IntegrationTest
  PASSWORD = "password123"

  def make_user(activated:, admin: false, email: nil)
    u = User.create!(
      email_address: email || "u#{SecureRandom.hex(4)}@example.com",
      password: PASSWORD, password_confirmation: PASSWORD, admin: admin
    )
    u.activate if activated
    u
  end

  def sign_in(user)
    post session_path, params: { email_address: user.email_address, password: PASSWORD }
  end

  # ── authentication ──────────────────────────────────────────────────────

  test "an activated user can sign in and out" do
    u = make_user(activated: true)
    sign_in u
    assert_redirected_to root_path
    get root_path
    assert_match u.email_address, response.body

    delete session_path
    get root_path
    assert_no_match u.email_address, response.body
  end

  test "the wrong password does not sign anyone in" do
    u = make_user(activated: true)
    post session_path, params: { email_address: u.email_address, password: "wrong" }
    get root_path
    assert_no_match u.email_address, response.body
  end

  # The whole point of the activated flag: a real password is not enough.
  test "an unactivated user cannot sign in even with the right password" do
    u = make_user(activated: false)
    sign_in u
    get root_path
    assert_no_match u.email_address, response.body
  end

  test "sessions carry the idle expiry the siblings use" do
    assert_equal 14.days, Authentication::SESSION_IDLE_TIMEOUT
    assert_equal 1.hour, Authentication::SESSION_TOUCH_INTERVAL
  end

  test "a session idle past the timeout stops working" do
    u = make_user(activated: true)
    sign_in u
    s = Session.find_by(user_id: u.id)
    Session.where(id: s.id).update_all(updated_at: (Authentication::SESSION_IDLE_TIMEOUT + 1.day).ago)

    get root_path
    assert_no_match u.email_address, response.body
    refute Session.exists?(s.id), "the stale session should be destroyed"
  end

  # ── no sign-up ──────────────────────────────────────────────────────────

  # Accounts are by invitation only. Both routes that used to create one go.
  test "there is no sign-up" do
    get "/signup"
    assert_response :not_found
    assert_no_difference -> { User.count } do
      post "/signup", params: { user: { email_address: "new@example.com", password: PASSWORD, password_confirmation: PASSWORD } }
      post "/users", params: { user: { email_address: "new@example.com", password: PASSWORD, password_confirmation: PASSWORD } }
    end
    get "/awaiting_activation"
    assert_response :not_found

    get root_path
    assert_no_match "Sign up", response.body
    assert_match "by invitation", response.body
  end

  test "an activated account can then sign in" do
    u = make_user(activated: false)
    sign_in u
    get root_path
    assert_no_match u.email_address, response.body

    u.activate
    sign_in u
    get root_path
    assert_match u.email_address, response.body
  end
end

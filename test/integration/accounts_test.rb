require "test_helper"

# The three things this app was given: authentication, activation, and an
# admin's ability to activate someone. Driven end to end rather than per unit,
# because the interesting part is the handover between them — a new account is
# inert, and something has to make it usable.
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

  # ── signing up ──────────────────────────────────────────────────────────

  test "signing up with no mail configured lands on awaiting activation" do
    assert_difference -> { User.count }, 1 do
      post signup_path, params: { user: {
        name: "someone", email_address: "new@example.com",
        password: PASSWORD, password_confirmation: PASSWORD } }
    end
    assert_redirected_to awaiting_activation_path(email: "new@example.com")
    refute User.find_by(email_address: "new@example.com").activated, "a new account must be inert"

    follow_redirect!
    assert_match(/isn't configured to send email/, response.body)
  end

  # Both routes reach users#create. Asserted because a throttle or a guard put
  # on only one of them would be bypassable through the other —
  # app_comparison/drift.md section 0z.
  test "both /signup and /users create an account" do
    %w[ /signup /users ].each do |path|
      assert_difference -> { User.count }, 1, "#{path} did not create a user" do
        post path, params: { user: {
          email_address: "p#{SecureRandom.hex(4)}@example.com",
          password: PASSWORD, password_confirmation: PASSWORD } }
      end
    end
  end

  test "the signup form promises no email when none is configured" do
    get signup_path
    assert_response :success
    assert_match(/doesn't send email/, response.body)
    assert_no_match(/We will email you a link/, response.body)
  end

  test "an already signed-in visitor is kept off the signup form" do
    sign_in make_user(activated: true)
    get signup_path
    assert_response :redirect
  end

  # ── activating someone ──────────────────────────────────────────────────

  test "an admin sees who is waiting and can activate them" do
    waiting = make_user(activated: false, email: "waiting@example.com")
    sign_in make_user(activated: true, admin: true)

    get unactivated_users_path
    assert_response :success
    assert_match "waiting@example.com", response.body

    post activate_user_path(waiting)
    assert_redirected_to unactivated_users_path
    assert waiting.reload.activated, "the account should now be active"

    # And the list no longer shows them. Asserted on the list's own empty
    # state, not on the address being absent from the page: the flash
    # deliberately names the account just activated, so the address is still
    # there and that is correct.
    get unactivated_users_path
    assert_match "No accounts are waiting", response.body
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

  # The gate is `admin?`, not the siblings' portal_manager? — this app has no
  # role system beyond the flag.
  test "a non-admin cannot see the waiting list or activate anyone" do
    waiting = make_user(activated: false)
    sign_in make_user(activated: true, admin: false)

    get unactivated_users_path
    assert_redirected_to root_path

    post activate_user_path(waiting)
    assert_redirected_to root_path
    refute waiting.reload.activated, "a non-admin must not be able to activate"
  end

  test "a signed-out visitor cannot activate anyone" do
    waiting = make_user(activated: false)
    post activate_user_path(waiting)
    assert_response :redirect
    refute waiting.reload.activated
  end

  # ── password reset ──────────────────────────────────────────────────────

  # The fixed shape. The version in sonore_etude, cloudrecorder and ugain sets
  # the submitted password and deactivates the account, so anyone who knows an
  # address can lock its owner out. This one refuses and says so.
  test "with no mail, a reset request changes nothing" do
    u = make_user(activated: true)
    before = u.password_digest

    post passwords_path, params: { email_address: u.email_address,
                                   password: "attacker-chosen", password_confirmation: "attacker-chosen" }
    assert_redirected_to new_session_path
    assert_equal before, u.reload.password_digest, "the password must not have changed"
    assert u.reload.activated, "the account must not have been deactivated"
  end
end

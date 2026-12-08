require "test_helper"

# Inviting people: an admin enters addresses, each gets an account nobody can
# use yet, and the link lets its owner choose a password and start.
class InvitesTest < ActionDispatch::IntegrationTest
  include ActionMailer::TestHelper

  PASSWORD = "password123"

  def make_user(admin: false, activated: true)
    u = User.create!(email_address: "u#{SecureRandom.hex(4)}@example.com", password: PASSWORD, admin: admin)
    u.activate if activated
    u
  end

  def sign_in(user)
    post session_path, params: { email_address: user.email_address, password: PASSWORD }
  end

  def with_mail(enabled)
    was = Rails.application.config.x.mail_enabled
    Rails.application.config.x.mail_enabled = enabled
    yield
  ensure
    Rails.application.config.x.mail_enabled = was
  end

  # The invitation links in some HTML or text: each is generated afresh, with
  # its own expiry, so compare who they resolve to, not the strings.
  def invited_users_in(text)
    text.scan(%r{/invites/accept#([^"\s]+)}).map { |(t)| User.find_by_token_for(:invite, CGI.unescapeHTML(t)) }
  end

  # What the invited person's browser does: open the link, whose fragment the
  # claim page posts.
  def follow_invitation(user)
    token = user.generate_token_for(:invite)
    get accept_invite_path
    assert_match "Opening your invitation", response.body
    post claim_invite_path, params: { token: token }
    follow_redirect!
  end

  setup do
    @admin = make_user(admin: true)
    sign_in @admin
  end

  test "inviting makes an unusable account and, with no mail, shows its link" do
    with_mail(false) do
      assert_no_emails do
        post invites_path, params: { emails: "New@Example.com, other@example.com" }
      end
    end
    follow_redirect!
    assert_match "new@example.com: invited", response.body

    user = User.find_by!(email_address: "new@example.com")
    assert_not user.activated?
    assert_equal @admin, user.invite_sent_by
    assert_includes invited_users_in(response.body), user
    assert User.exists?(email_address: "other@example.com")
  end

  test "with mail on, the link is emailed" do
    with_mail(true) do
      assert_emails 1 do
        post invites_path, params: { emails: "new@example.com" }
      end
    end
    user = User.find_by!(email_address: "new@example.com")
    assert_equal [ user ], invited_users_in(ActionMailer::Base.deliveries.last.body.to_s)
  end

  test "the invited person chooses a password and is signed in, in their groups" do
    group = Group.create!(name: "Readers")
    post invites_path, params: { emails: "new@example.com", group_ids: [ group.id ] }
    user = User.find_by!(email_address: "new@example.com")
    assert group.member?(user)

    delete session_path
    follow_invitation(user)
    assert_match "Set up your account", response.body

    patch accept_invite_path, params: { name: "newbie", password: PASSWORD, password_confirmation: PASSWORD }
    assert_redirected_to root_path
    assert user.reload.activated?
    assert_equal "newbie", user.name
    follow_redirect!
    assert_match "new@example.com", response.body # signed in

    delete session_path
    sign_in user
    get account_path
    assert_response :success
    assert_match "Readers", response.body
  end

  test "an invited account cannot be signed in to before it is accepted" do
    post invites_path, params: { emails: "new@example.com" }
    delete session_path
    post session_path, params: { email_address: "new@example.com", password: "" }
    get root_path
    assert_no_match "new@example.com", response.body
  end

  test "a link stops working once used, once sent again, and after a week" do
    post invites_path, params: { emails: "new@example.com" }
    user = User.find_by!(email_address: "new@example.com")
    old_token = user.generate_token_for(:invite)

    post resend_invite_path(user)
    post claim_invite_path, params: { token: old_token }
    follow_redirect!
    assert_response :not_found
    assert_match "isn't valid", response.body

    week_old = user.reload.generate_token_for(:invite)
    travel (User::INVITE_LIFETIME + 1.hour) do
      post claim_invite_path, params: { token: week_old }
      follow_redirect!
      assert_response :not_found
    end

    used = user.reload.generate_token_for(:invite)
    follow_invitation(user)
    patch accept_invite_path, params: { password: PASSWORD, password_confirmation: PASSWORD }
    assert user.reload.activated?
    post claim_invite_path, params: { token: used }
    follow_redirect!
    assert_response :not_found
  end

  test "accepting with the name left blank works" do
    post invites_path, params: { emails: "new@example.com" }
    user = User.find_by!(email_address: "new@example.com")
    delete session_path
    follow_invitation(user)
    patch accept_invite_path, params: { name: "", password: PASSWORD, password_confirmation: PASSWORD }
    assert_redirected_to root_path
    assert user.reload.activated?
    assert_nil user.name
  end

  test "a bad password keeps the form, and a blank one is refused" do
    post invites_path, params: { emails: "new@example.com" }
    user = User.find_by!(email_address: "new@example.com")
    delete session_path
    follow_invitation(user)

    patch accept_invite_path, params: { password: "", password_confirmation: "" }
    assert_response :unprocessable_entity
    patch accept_invite_path, params: { password: "short", password_confirmation: "short" }
    assert_response :unprocessable_entity
    patch accept_invite_path, params: { password: PASSWORD, password_confirmation: "different1" }
    assert_response :unprocessable_entity
    assert_not user.reload.activated?
  end

  test "an active account is reported, not reinvited" do
    active = make_user
    post invites_path, params: { emails: "#{active.email_address} not-an-address" }
    follow_redirect!
    assert_match "already has an account", response.body
    assert_match "isn&#39;t an email address", response.body
    assert_nil active.reload.invite_sent_at
  end

  # From before accounts were by invitation: signed up, never activated.
  test "an older account never activated is invited like a new one" do
    waiting = make_user(activated: false)
    post invites_path, params: { emails: waiting.email_address }
    assert waiting.reload.invite_pending?
    delete session_path
    follow_invitation(waiting)
    patch accept_invite_path, params: { password: "a-new-pass1", password_confirmation: "a-new-pass1" }
    assert waiting.reload.activated?
  end

  test "a pending invitation can be withdrawn" do
    post invites_path, params: { emails: "new@example.com" }
    user = User.find_by!(email_address: "new@example.com")

    delete invite_path(user)
    assert_not User.exists?(user.id)
  end

  test "a basic user cannot invite anyone" do
    basic = make_user
    sign_in basic
    get invites_path
    assert_redirected_to root_path
    post invites_path, params: { emails: "new@example.com" }
    assert_redirected_to root_path
    assert_not User.exists?(email_address: "new@example.com")
  end
end

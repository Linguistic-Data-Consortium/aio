require "test_helper"

# The one page this app has beyond the auth flow: a signed-in user's own
# account. Everything else the siblings put around an account — the projects,
# tasks and kits tables — is deliberately absent here.
class AccountPageTest < ActionDispatch::IntegrationTest
  PASSWORD = "password123"

  def make_user(admin: false, name: nil)
    u = User.create!(email_address: "u#{SecureRandom.hex(4)}@example.com",
                     name: name, password: PASSWORD, password_confirmation: PASSWORD,
                     admin: admin)
    u.activate
    u
  end

  def sign_in(user)
    post session_path, params: { email_address: user.email_address, password: PASSWORD }
  end

  test "a signed-out visitor cannot see it" do
    get account_path
    assert_response :redirect
    assert_redirected_to new_session_path
  end

  test "a signed-in user sees their own account" do
    u = make_user(name: "Ada")
    sign_in u

    get account_path
    assert_response :success
    assert_match u.email_address, response.body
    assert_match "Ada", response.body
    assert_match(/Active/, response.body)
  end

  test "a user with no name gets a placeholder, not a blank or the word nil" do
    u = make_user(name: nil)
    sign_in u
    get account_path
    assert_response :success
    assert_no_match(/nil/, response.body)
  end

  # The reason this is /account and not resources :users's member show: there
  # is no route that takes an id, so there is no id to change. Asserted
  # because the obvious "tidy-up" later is to fold it into resources :users,
  # which would quietly add one.
  #
  # A 404 rather than a raise: show_exceptions is :rescuable in the test
  # environment, so a RoutingError arrives as the response a visitor would
  # actually get. Checked, rather than assumed from the first guess.
  test "there is no route to somebody else's account page" do
    other = make_user
    sign_in make_user

    get "/users/#{other.id}"
    assert_response :not_found
    assert_no_match other.email_address, response.body
  end

  test "it shows the admin role only to an admin" do
    sign_in make_user(admin: false)
    get account_path
    assert_no_match(/Administrator/, response.body)

    delete session_path
    sign_in make_user(admin: true)
    get account_path
    assert_match(/Administrator/, response.body)
  end

  # An admin's route to the activation list runs through here as well as the
  # home page, since this is where an admin lands when checking their account.
  test "an admin is offered the activation list and a non-admin is not" do
    sign_in make_user(admin: true)
    get account_path
    assert_match unactivated_users_path, response.body

    delete session_path
    sign_in make_user(admin: false)
    get account_path
    assert_no_match unactivated_users_path, response.body
  end

  test "the home page links to it when signed in, and not when signed out" do
    get root_path
    assert_no_match account_path, response.body

    sign_in make_user
    get root_path
    assert_match account_path, response.body
  end

  test "it offers a way to change the password" do
    sign_in make_user
    get account_path
    assert_match account_password_path, response.body
  end
end

class UsersController < ApplicationController
  # Accounts are by invitation only (InvitesController): there is no sign-up.
  before_action :admin_only, only: %i[ index ]

  # The signed-in user's own account. Deliberately not `resources :users`'s
  # member show: there is no route to anyone else's page, so this cannot be
  # turned into a way to read another account by changing an id. Authentication
  # is required by default (the Authentication concern), so the only thing this
  # needs is to show Current.user.
  def show
    @user = Current.user
  end

  # Every account, for admins: who they are, their groups, and the place to
  # make a password-reset link for someone locked out.
  def index
    @users = User.includes(:groups).order(:email_address)
  end
end

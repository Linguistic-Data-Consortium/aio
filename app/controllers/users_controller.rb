class UsersController < ApplicationController
  # Direct account creation is public — but only for signed-out visitors
  # (require_no_authentication); an already-signed-in visitor already has an
  # account.
  allow_unauthenticated_access only: %i[ new create ]
  before_action :require_no_authentication, only: %i[ new create ]

  # Activating other people is for admins. The sibling apps guard this with
  # `portal_manager?`, a role system this app does not have and was not asked
  # for; `admin?` is the whole of its role model, so that is the gate.
  before_action :admin_only, only: %i[ index unactivated activate ]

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

  # Sign-up form.
  def new
    @user = User.new
  end

  # Sign-up submission. Three outcomes, and which one you get depends on the
  # instance rather than on anything the visitor did:
  #
  #   development      activated at once and signed in, so you can get on
  #   mail enabled     an activation link is sent
  #   no mail (default) the account waits for an admin — /awaiting_activation
  #                    says so, and #unactivated below is where they do it
  def create
    @user = User.new(user_params)
    if @user.save
      if Rails.env.development?
        @user.activate
        start_new_session_for @user
        redirect_to root_url
      elsif Rails.application.config.x.mail_enabled
        @user.send_activation_email
        flash[:info] = "Please check your email to activate your account."
        redirect_to root_url
      else
        redirect_to awaiting_activation_path(email: @user.email_address)
      end
    else
      render :new, status: :unprocessable_entity
    end
  end

  # Everyone still waiting. Rendered as a page here rather than as JSON: the
  # sibling apps answer this to a Svelte dashboard, and this app has no JS
  # build at all, so the list and its buttons are server-rendered.
  def unactivated
    # Invited accounts wait on their owner, not on an admin, and activating
    # one here would leave it with a password nobody knows: they're on the
    # invitations page instead.
    @users = User.where(activated: false, invite_sent_at: nil).order(:created_at)
  end

  # Flip the activated flag on one account. Admin only, and POST rather than
  # GET because it changes something.
  def activate
    user = User.where(invite_sent_at: nil).find(params[:id])
    user.activate
    redirect_to unactivated_users_path, notice: "#{user.email_address} is now active."
  end

  private
    def user_params
      params.expect(user: [ :name, :email_address, :password, :password_confirmation ])
    end
end

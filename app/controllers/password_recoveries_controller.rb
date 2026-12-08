# Getting back into an account whose password is lost. This instance sends no
# email, so an admin makes a reset link on the Users page and passes it on;
# its owner follows it and chooses a new password.
#
# The link is /recover#<token>, handled as invitations are (InvitesController):
# the fragment never reaches the server or its logs; the claim page posts it
# (#claim) and it waits in the session while the form is filled in. The token
# is User's generates_token_for :recovery: good for a day, and void once used,
# cancelled or replaced.
class PasswordRecoveriesController < ApplicationController
  allow_unauthenticated_access only: %i[ show claim update ]
  before_action :admin_only, only: %i[ create destroy ]
  rate_limit to: 10, within: 3.minutes, only: %i[ claim update ],
             with: -> { redirect_to recover_password_path, alert: "Try again later." }

  # Admin: make a link (replacing any earlier one).
  def create
    user = User.all_activated.find(params[:user_id])
    user.issue_recovery!
    redirect_to users_path(anchor: "user_#{user.id}"),
                notice: "Reset link made for #{user.email_address}. Copy it from the list and pass it on."
  end

  # Admin: cancel an outstanding link.
  def destroy
    user = User.find(params[:user_id])
    user.cancel_recovery!
    redirect_to users_path, notice: "Reset link for #{user.email_address} cancelled."
  end

  # The form when the session holds a good token; otherwise the claim page.
  def show
    return render(:claim) if session[:recovery_token].blank?
    @user = user_from_session
    render :edit if @user
  end

  def claim
    session[:recovery_token] = params[:token].to_s
    redirect_to recover_password_path
  end

  def update
    @user = user_from_session
    return unless @user

    if params[:password].blank?
      flash.now[:alert] = "Choose a new password."
      return render(:edit, status: :unprocessable_entity)
    end

    if @user.update(params.permit(:password, :password_confirmation))
      session.delete(:recovery_token)
      @user.cancel_recovery!
      # Whoever knew the old password is signed out everywhere.
      @user.sessions.destroy_all
      start_new_session_for @user
      redirect_to root_path, notice: "Your password has been changed."
    else
      flash.now[:alert] = @user.errors.full_messages.to_sentence
      render :edit, status: :unprocessable_entity
    end
  end

  private
    def user_from_session
      user = User.find_by_token_for(:recovery, session[:recovery_token].to_s)
      return user if user&.activated? && user.recovery_pending?

      session.delete(:recovery_token)
      render :invalid, status: :not_found
      nil
    end
end

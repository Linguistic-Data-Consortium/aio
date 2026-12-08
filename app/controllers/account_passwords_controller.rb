# Changing your own password while signed in: the current one, then the new
# one twice. Every other session of yours is signed out, so a change evicts
# anyone else who knew the old password; this one stays signed in.
class AccountPasswordsController < ApplicationController
  rate_limit to: 10, within: 3.minutes, only: :update,
             with: -> { redirect_to account_password_path, alert: "Try again later." }

  def edit
  end

  def update
    user = Current.user
    if params[:password].blank?
      flash.now[:alert] = "Choose a new password."
      return render(:edit, status: :unprocessable_entity)
    end

    # password_challenge is has_secure_password's check of the current
    # password: a wrong one is a validation error, and nothing is saved.
    if user.update(params.permit(:password, :password_confirmation, :password_challenge))
      user.sessions.where.not(id: Current.session.id).destroy_all
      redirect_to account_path, notice: "Your password has been changed."
    else
      flash.now[:alert] = user.errors.full_messages.to_sentence
      render :edit, status: :unprocessable_entity
    end
  end
end

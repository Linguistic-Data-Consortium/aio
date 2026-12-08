class AccountActivationsController < ApplicationController
  allow_unauthenticated_access only: %i[ edit ]

  def edit
    user = User.find_by(email_address: params[:email])
    if user && user.authenticated?(:activation, params[:id])
      if user.activated
        flash[:success] = "Already activated"
      else
        user.activate
        flash[:success] = "Account activated!"
      end
    else
      flash[:danger] = "Invalid activation link"
    end
    redirect_to root_url
  end
end

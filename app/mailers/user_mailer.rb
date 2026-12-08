class UserMailer < ApplicationMailer
  def account_activation(user)
    @user = user
    mail to: user.email_address, subject: "Account activation"
  end
end

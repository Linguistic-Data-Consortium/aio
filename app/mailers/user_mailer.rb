class UserMailer < ApplicationMailer
  def account_activation(user)
    @user = user
    mail to: user.email_address, subject: "Account activation"
  end

  def invite(user)
    @user = user
    mail to: user.email_address, subject: "You're invited"
  end
end

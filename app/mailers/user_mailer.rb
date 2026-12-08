class UserMailer < ApplicationMailer
  def invite(user)
    @user = user
    mail to: user.email_address, subject: "You're invited"
  end
end

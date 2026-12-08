# Invitations: an admin enters email addresses, each gets an account that
# can't be used yet, and its owner follows a link to choose a password.
#
# Sending. With mail enabled (config.x.mail_enabled) the link is emailed. With
# it off, the invitations page shows each pending invitation's link for the
# admin to pass on. Either way the link is the same.
#
# The link. /invites/accept#<token>: the token is in the fragment, which a
# browser never sends, so it stays out of the server's and any proxy's logs.
# The claim page's script posts it (#claim), and from there it lives in the
# session while the person fills in the form (#accept, #complete). The token
# is User's generates_token_for :invite: good for a week, and void once the
# account is activated or the invitation is sent again.
#
# Groups. The admin can tick groups on the invite form, and each address is
# added to them, so someone arrives already in the right groups.
class InvitesController < ApplicationController
  allow_unauthenticated_access only: %i[ accept claim complete ]
  before_action :admin_only, only: %i[ index create resend destroy ]

  EMAIL_SEPARATORS = /[\s,;]+/

  def index
    @invitations = User.invited.includes(:invite_sent_by, :groups).order(invite_sent_at: :desc)
    @groups = Group.sorted
  end

  # One line of outcome per address, shown on the invitations page.
  def create
    groups = Group.where(id: params[:group_ids])
    addresses = params[:emails].to_s.split(EMAIL_SEPARATORS).map { |e| e.strip.downcase }.reject(&:blank?).uniq
    results = addresses.map { |address| invite(address, groups) }
    results = [ "No email addresses given." ] if results.empty?
    flash[:invite_results] = results
    redirect_to invites_path
  end

  def resend
    user = pending_invitation
    user.stamp_invite!(Current.user)
    redirect_to invites_path, notice: deliver(user, "sent again")
  end

  # Withdrawing an invitation removes the account it made, which nobody has
  # been able to use.
  def destroy
    user = pending_invitation
    user.destroy
    redirect_to invites_path, notice: "Invitation to #{user.email_address} withdrawn."
  end

  # The form when the session holds a good token; otherwise the claim page,
  # whose script reads the token from the fragment and posts it to #claim.
  def accept
    return render(:claim) if session[:invite_token].blank?
    @user = invited_user_from_session
    render :accept if @user
  end

  def claim
    session[:invite_token] = params[:token].to_s
    redirect_to accept_invite_path
  end

  def complete
    @user = invited_user_from_session
    return unless @user

    if params[:password].blank?
      flash.now[:alert] = "Choose a password."
      return render(:accept, status: :unprocessable_entity)
    end

    if @user.update(params.permit(:name, :password, :password_confirmation))
      session.delete(:invite_token)
      @user.activate
      start_new_session_for @user
      redirect_to root_path, notice: "Welcome! Your account is ready."
    else
      flash.now[:alert] = @user.errors.full_messages.to_sentence
      render :accept, status: :unprocessable_entity
    end
  end

  private
    def invite(address, groups)
      return "#{address} isn't an email address." unless address.match?(User::VALID_EMAIL_REGEX)

      user = User.find_by(email_address: address)
      outcome =
        if user.nil?
          user = User.create_invited!(address, sent_by: Current.user)
          deliver(user, "invited")
        elsif user.invite_pending?
          user.stamp_invite!(Current.user)
          deliver(user, "sent again")
        elsif user.activated?
          "#{address} already has an account."
        else
          # Made before accounts were by invitation, and never activated: the
          # invitation is how they get in now.
          user.stamp_invite!(Current.user)
          deliver(user, "invited")
        end

      added = groups.reject { |g| g.member?(user) }.each { |g| g.users << user }
      outcome += " Added to #{added.map(&:name).to_sentence}." if added.any?
      outcome
    end

    def deliver(user, what)
      if Rails.application.config.x.mail_enabled
        user.send_invitation_email
        "#{user.email_address}: #{what}, by email."
      else
        "#{user.email_address}: #{what}. This instance sends no email: copy their link below and pass it on."
      end
    end

    def pending_invitation
      User.invited.where(activated: false).find(params[:id])
    end

    def invited_user_from_session
      user = User.find_by_token_for(:invite, session[:invite_token].to_s)
      return user if user

      session.delete(:invite_token)
      render :invalid, status: :not_found
      nil
    end
end

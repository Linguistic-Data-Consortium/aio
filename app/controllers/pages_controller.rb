class PagesController < ApplicationController
  allow_unauthenticated_access only: %i[ home awaiting_activation ]

  before_action :admin_only, only: :dashboard

  def home
  end

  # The admin pages, from home's My Dashboard card.
  def dashboard
    @users = User.count
    @waiting = User.where(activated: false, invite_sent_at: nil).count
    @pending_invites = User.invited.where(activated: false).count
    @groups = Group.count
    @act_it_out_group = Group.find_by("LOWER(name) = ?", User::ACT_IT_OUT_GROUP.downcase)
  end

  # Shown after signing up on an instance with no outbound mail. @email is
  # passed through so the page can tell the visitor which address an
  # administrator needs to activate.
  def awaiting_activation
    @email = params[:email]
  end
end

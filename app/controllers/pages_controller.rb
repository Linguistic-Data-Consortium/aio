class PagesController < ApplicationController
  allow_unauthenticated_access only: %i[ home ]

  before_action :admin_only, only: :dashboard

  def home
  end

  # The admin pages, from home's My Dashboard card.
  def dashboard
    @users = User.count
    @pending_invites = User.invited.where(activated: false).count
    @groups = Group.count
    @act_it_out_group = Group.find_by("LOWER(name) = ?", User::ACT_IT_OUT_GROUP.downcase)
  end
end

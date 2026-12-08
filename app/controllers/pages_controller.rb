class PagesController < ApplicationController
  allow_unauthenticated_access only: %i[ home awaiting_activation ]

  before_action :admin_only, only: :dashboard

  def home
  end

  # The admin pages, from home's My Dashboard card.
  def dashboard
  end

  # Shown after signing up on an instance with no outbound mail. @email is
  # passed through so the page can tell the visitor which address an
  # administrator needs to activate.
  def awaiting_activation
    @email = params[:email]
  end
end

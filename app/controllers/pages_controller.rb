class PagesController < ApplicationController
  allow_unauthenticated_access only: %i[ home awaiting_activation ]

  def home
  end

  # Shown after signing up on an instance with no outbound mail. @email is
  # passed through so the page can tell the visitor which address an
  # administrator needs to activate.
  def awaiting_activation
    @email = params[:email]
  end
end

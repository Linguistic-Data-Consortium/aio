class ApplicationController < ActionController::Base
  include Authentication
  include SessionsHelper

  # Only allow modern browsers supporting webp images, web push, badges, import maps, CSS nesting, and CSS :has.
  allow_browser versions: :modern

  # Changes to the importmap will invalidate the etag for HTML responses
  stale_when_importmap_changes

  private
    # Before-action for pages only an admin may use. Admin is the one role
    # this app has; groups are just named sets of users.
    def admin_only
      return if authenticated? && Current.user&.admin?
      redirect_to root_path, alert: "Not authorised."
    end
end

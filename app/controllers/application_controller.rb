class ApplicationController < ActionController::Base
  include Authentication
  include SessionsHelper

  # Only allow modern browsers supporting webp images, web push, badges, import maps, CSS nesting, and CSS :has.
  allow_browser versions: :modern

  # Changes to the importmap will invalidate the etag for HTML responses
  stale_when_importmap_changes

  # A JSON request whose CSRF token doesn't match the sign-in: a page left open
  # across a sign-out, or one whose sign-in was replaced. A 401, like a request
  # with no sign-in at all, so the page can say so (Act it Out's server.js);
  # anything else keeps Rails' own 422.
  rescue_from ActionController::InvalidAuthenticityToken do |e|
    raise e unless request.format.json?
    head :unauthorized
  end

  private
    # Before-action for pages only an admin may use. Admin is the one role
    # this app has; groups are just named sets of users.
    def admin_only
      return if authenticated? && Current.user&.admin?
      redirect_to root_path, alert: "Not authorised."
    end
end

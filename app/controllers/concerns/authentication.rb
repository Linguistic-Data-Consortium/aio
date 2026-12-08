module Authentication
  extend ActiveSupport::Concern

  included do
    before_action :require_authentication
    helper_method :authenticated?
  end

  class_methods do
    def allow_unauthenticated_access(**options)
      skip_before_action :require_authentication, **options
    end
  end

  private
    def authenticated?
      resume_session
    end

    def require_authentication
      resume_session || request_authentication
    end

    # The inverse of require_authentication: for actions meant only for
    # anonymous visitors (enrolling, signing up), blocks an already-signed-in
    # user rather than letting them create a second account on top of theirs.
    def require_no_authentication
      return unless authenticated?

      respond_to do |format|
        format.json { render json: { errors: [ "You're already signed in." ] }, status: :forbidden }
        format.html { redirect_to root_path, alert: "You're already signed in." }
      end
    end

    def resume_session
      Current.session ||= find_session_by_cookie
    end

    # A session nobody has used for this long is gone, so a cookie copied off a
    # machine stops working. Use is recorded at most hourly, to keep a write off
    # every request.
    SESSION_IDLE_TIMEOUT = 14.days
    SESSION_TOUCH_INTERVAL = 1.hour

    # Two guards, and the order matters.
    #
    # `where.associated(:user)` first: a session whose user has since been
    # deleted is not a valid session. Returning it would let
    # require_authentication pass while current_user stays nil, and the first
    # `current_user.something` in a view 500s instead of the visitor simply
    # being asked to sign in. This one is local to this app — the sibling the
    # idle expiry was ported from has no such check, so it had to be kept
    # rather than overwritten.
    def find_session_by_cookie
      return unless cookies.signed[:session_id]

      session = Session.where.associated(:user).find_by(id: cookies.signed[:session_id])
      return unless session

      if session.updated_at < SESSION_IDLE_TIMEOUT.ago
        session.destroy
        return
      end

      session.touch if session.updated_at < SESSION_TOUCH_INTERVAL.ago
      session
    end

    def request_authentication
      session[:return_to_after_authenticating] = request.url
      redirect_to new_session_path
    end

    def after_authentication_url
      session.delete(:return_to_after_authenticating) || root_url
    end

    def start_new_session_for(user)
      user.sessions.create!(user_agent: request.user_agent, ip_address: request.remote_ip).tap do |session|
        Current.session = session
        cookies.signed.permanent[:session_id] = { value: session.id, httponly: true, same_site: :lax }
      end
    end

    def terminate_session
      Current.session.destroy
      cookies.delete(:session_id)
    end

end

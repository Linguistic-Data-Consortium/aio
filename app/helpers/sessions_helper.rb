module SessionsHelper
  def current_user
    @current_user ||= Current.user
  end

  def current_user?(user)
    user == current_user
  end

  def signed_in?
    !current_user.nil?
  end

  def admin?
    signed_in? ? current_user.admin? : false
  end

  # Before-action guard for admin-only pages.
  def admin_user
    unless admin?
      flash[:error] = "You must be a sysadmin to access this page."
      redirect_to(root_path)
    end
  end
end

class User < ApplicationRecord
  has_secure_password
  has_many :sessions, dependent: :destroy

  normalizes :email_address, with: ->(e) { e.strip.downcase }

  # Token used by PasswordsController for the emailed reset link. Invalidated
  # once the password changes because it's derived from the password salt.
  generates_token_for :password_reset, expires_in: 15.minutes do
    password_salt&.last(10)
  end

  attr_accessor :remember_token, :activation_token, :reset_token
  before_create :create_activation_digest

  VALID_USERNAME_REGEX = /\A[-a-zA-Z0-9_.]+\Z/
  validates :name, length: { maximum: 30 }, format: { with: VALID_USERNAME_REGEX },
                   uniqueness: { case_sensitive: false }, allow_nil: true

  VALID_EMAIL_REGEX = /\A[-\w+.]+@([-a-z\d]+\.)+[a-z]+\z/i
  validates :email_address, presence: true, length: { maximum: 255 },
                            format: { with: VALID_EMAIL_REGEX },
                            uniqueness: { case_sensitive: false }

  MINIMUM_PASSWORD_LENGTH = 8
  validates :password, presence: true, length: { minimum: MINIMUM_PASSWORD_LENGTH }, allow_nil: true

  scope :all_activated, -> { where(activated: true) }
  scope :sorted, -> { order("name ASC") }

  def self.digest(string)
    cost = ActiveModel::SecurePassword.min_cost ? BCrypt::Engine::MIN_COST : BCrypt::Engine.cost
    BCrypt::Password.create(string, cost: cost)
  end

  def self.new_token
    SecureRandom.urlsafe_base64
  end

  # Compares an incoming token against the stored digest for a given attribute
  # (e.g. :activation). Used by the emailed account-activation link.
  def authenticated?(attribute, token)
    digest = send("#{attribute}_digest")
    return false if digest.nil?

    BCrypt::Password.new(digest).is_password?(token)
  end

  def activate
    now = Time.zone.now
    update_columns(activated: true, activated_at: now, confirmed_at: now)
  end

  # Flips the user back to "not activated" and tears down all live sessions.
  # Used when a password reset is requested on an instance without outbound
  # mail — the user is parked until an administrator verifies them.
  def deactivate
    update_columns(activated: false, activated_at: nil, confirmed_at: nil)
    sessions.destroy_all
  end

  def send_activation_email
    UserMailer.account_activation(self).deliver_now
  end

  def send_activation_email_after_updating_digest
    create_activation_digest
    save
    send_activation_email
  end

  def account_type
    admin? ? "admin" : "basic"
  end

  private

  def create_activation_digest
    self.activation_token = User.new_token
    self.activation_digest = User.digest(activation_token)
  end
end

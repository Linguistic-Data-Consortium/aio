class User < ApplicationRecord
  has_secure_password
  has_many :sessions, dependent: :destroy
  has_many :group_users, dependent: :destroy
  has_many :groups, through: :group_users
  # Act it Out's reading sessions this account ran. Kept if the account goes:
  # the children's records aren't the adult's to take with them.
  has_many :reading_sessions, dependent: :restrict_with_error
  belongs_to :invite_sent_by, class_name: "User", optional: true

  normalizes :email_address, with: ->(e) { e.strip.downcase }
  # The name is optional, and a form left blank sends "", not nil: blank is no
  # name, or the format check below would reject it.
  normalizes :name, with: ->(n) { n.strip.presence }

  # A reset link an admin makes for someone locked out
  # (PasswordRecoveriesController). Void once used (the password salt changes),
  # once the admin cancels it or makes another (recovery_issued_at changes), and
  # after a day.
  RECOVERY_LIFETIME = 1.day
  generates_token_for :recovery, expires_in: RECOVERY_LIFETIME do
    [ password_salt&.last(10), recovery_issued_at&.iso8601(6) ]
  end

  # The link in an invitation (InvitesController). Signed rather than stored,
  # and void once the account is activated or the invitation is sent again,
  # since both are part of what the token is derived from. Microseconds, so
  # that sending again voids the old link even within the same second.
  INVITE_LIFETIME = 7.days
  generates_token_for :invite, expires_in: INVITE_LIFETIME do
    [ activated?, invite_sent_at&.iso8601(6) ]
  end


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
  scope :invited, -> { where.not(invite_sent_at: nil) }

  def activate
    now = Time.zone.now
    update_columns(activated: true, activated_at: now, confirmed_at: now)
  end

  def issue_recovery!
    update_columns(recovery_issued_at: Time.current)
  end

  def cancel_recovery!
    update_columns(recovery_issued_at: nil)
  end

  # A link outstanding and still within its lifetime. (One already used is
  # cleared when it's used.)
  def recovery_pending?
    recovery_issued_at.present? && recovery_issued_at > RECOVERY_LIFETIME.ago
  end

  def recovery_token
    generate_token_for(:recovery) if recovery_pending?
  end


  # A new account for someone an admin is inviting. It can't be signed in to:
  # it isn't activated, and its password is random and never shown. Accepting
  # the invitation sets a real one and activates it.
  def self.create_invited!(email_address, sent_by:)
    create!(email_address: email_address, password: SecureRandom.base58(32)).tap { |u| u.stamp_invite!(sent_by) }
  end

  # Sending (or sending again) an invitation. Changing invite_sent_at is what
  # voids any earlier link.
  def stamp_invite!(sent_by)
    update_columns(invite_sent_at: Time.current, invite_sent_by_id: sent_by.id)
  end

  def invite_pending?
    invite_sent_at.present? && !activated?
  end

  def invite_expired?
    invite_pending? && invite_sent_at < INVITE_LIFETIME.ago
  end

  def send_invitation_email
    UserMailer.invite(self).deliver_now
  end

  # Members of this group, and admins, may use Act it Out. The group is made
  # by db/seeds.rb; it's found by name, so renaming it takes their access away.
  ACT_IT_OUT_GROUP = "Act It Out Test"

  def act_it_out?
    admin? || in_group?(ACT_IT_OUT_GROUP)
  end

  # The group for Act it Out's further features, such as downloading the
  # recordings, without being a site admin. Made by db/seeds.rb, and found by
  # name. As in ugain, being an admin doesn't make you a member; but admins
  # may use the features anyway (reading_passage_data?).
  READING_PASSAGE_ADMINS = "Reading Passage Admins"

  def reading_passage_admin?
    in_group?(READING_PASSAGE_ADMINS)
  end

  # Who may use those features: the group's members, and admins.
  def reading_passage_data?
    admin? || reading_passage_admin?
  end

  def in_group?(name)
    groups.where("LOWER(groups.name) = ?", name.downcase).exists?
  end

  def display_name
    name.presence || email_address
  end

  def account_type
    admin? ? "admin" : "basic"
  end
end

# A named set of users, managed by admins. There are no predetermined groups:
# an admin makes the ones they need. A user in no group, and not an admin, is a
# basic user.
class Group < ApplicationRecord
  has_many :group_users, dependent: :destroy
  has_many :users, through: :group_users

  normalizes :name, with: ->(n) { n.strip }
  validates :name, presence: true, length: { maximum: 50 }, uniqueness: { case_sensitive: false }

  scope :sorted, -> { order(:name) }

  def member?(user)
    group_users.exists?(user_id: user.id)
  end

  # Everyone who could be added: activated accounts not already in it.
  def users_not_in
    User.all_activated.where.not(id: group_users.select(:user_id)).order(:name, :email_address)
  end
end

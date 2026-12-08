# One user's membership of one group.
class GroupUser < ApplicationRecord
  belongs_to :group
  belongs_to :user

  # Matches the unique index on (group_id, user_id), so a duplicate is a
  # validation error rather than RecordNotUnique.
  validates :user_id, uniqueness: { scope: :group_id, message: "is already a member of this group" }
end

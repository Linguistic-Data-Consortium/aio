# When an admin last made a password-reset link for this account (there's no
# email, so they pass it on themselves). The link is a signed token derived
# partly from this, so clearing or replacing it voids the link.
class AddRecoveryToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :recovery_issued_at, :datetime
  end
end

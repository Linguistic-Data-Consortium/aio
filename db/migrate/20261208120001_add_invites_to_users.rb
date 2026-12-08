# An invited account is a user row that exists before its owner has chosen a
# password. These record who asked for it and when; the link itself is a
# signed token (User's generates_token_for :invite), so nothing secret is
# stored.
class AddInvitesToUsers < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :invite_sent_at, :datetime
    add_reference :users, :invite_sent_by, foreign_key: { to_table: :users, on_delete: :nullify }
  end
end

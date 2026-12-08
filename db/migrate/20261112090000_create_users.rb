# The family's users table, copied field for field from sonore_etude's schema
# so an account row means the same thing in both. `activated` defaults to
# false: an account is inert until a link is followed or an admin flips it.
class CreateUsers < ActiveRecord::Migration[8.1]
  def change
    create_table :users do |t|
      t.string   :name
      t.string   :email_address, null: false
      t.string   :password_digest, null: false
      t.boolean  :activated, default: false
      t.datetime :activated_at
      t.string   :activation_digest
      t.boolean  :admin, default: false
      t.datetime :confirmed_at
      t.timestamps
    end
    add_index :users, :email_address, unique: true
  end
end

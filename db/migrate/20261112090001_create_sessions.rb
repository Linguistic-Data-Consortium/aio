# One row per signed-in browser. `updated_at` is what the idle expiry in
# Authentication#find_session_by_cookie reads, so a session nobody has used
# for SESSION_IDLE_TIMEOUT is destroyed rather than honoured.
class CreateSessions < ActiveRecord::Migration[8.1]
  def change
    create_table :sessions do |t|
      t.references :user, null: false, foreign_key: true
      t.string :ip_address
      t.string :user_agent
      t.timestamps
    end
  end
end

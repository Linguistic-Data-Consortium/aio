# This file should ensure the existence of records required to run the application in every environment (production,
# development, test). The code here should be idempotent so that it can be executed at any point in every environment.
# The data can then be loaded with the bin/rails db:seed command (or created alongside the database with db:setup).
#
# Example:
#
#   ["Action", "Comedy", "Drama", "Horror"].each do |genre_name|
#     MovieGenre.find_or_create_by!(name: genre_name)
#   end

# The group whose members may use Act it Out (User::ACT_IT_OUT_GROUP).
Group.find_or_create_by!(name: User::ACT_IT_OUT_GROUP)

# The group whose members may use Act it Out's further features, such as
# downloading the recordings (User::READING_PASSAGE_ADMINS).
Group.find_or_create_by!(name: User::READING_PASSAGE_ADMINS)

# Be sure to restart your server when you modify this file.

# Version of your assets, change this if you want to expire all your assets.
Rails.application.config.assets.version = "1.0"

# Add additional assets to the asset load path.
# Rails.application.config.assets.paths << Emoji.images_path

# Exact copies of Xin Wei's Act it Out stylesheets, one per version
# (vendor/act_it_out/version_<v>/styles.css). Outside app/assets, so the
# layout's stylesheet_link_tag :app doesn't load them on every page: only a
# version's page links its own (ActItOutController#show).
Rails.application.config.assets.paths << Rails.root.join("vendor/act_it_out")

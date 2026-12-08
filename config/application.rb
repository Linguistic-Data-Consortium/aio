require_relative "boot"

require "rails/all"

# Require the gems listed in Gemfile, including any gems
# you've limited to :test, :development, or :production.
Bundler.require(*Rails.groups)

module Aio
  class Application < Rails::Application
    # Initialize configuration defaults for originally generated Rails version.
    config.load_defaults 8.1

    # Please, add to the `ignore` list any other `lib` subdirectories that do
    # not contain `.rb` files, or that should not be reloaded or eager loaded.
    # Common ones are `templates`, `generators`, or `middleware`, for example.
    config.autoload_lib(ignore: %w[assets tasks])

    # Outbound email is opt-in. When off (the default), the account-activation
    # and password-reset flows fall back to their mailless variants.
    #
    # Set MAIL_ENABLED: true under env.clear in your deploy config when this
    # app gets SMTP credentials, and set it in the *same* change. An instance
    # with working SMTP and this flag unset will tell people it sends no email
    # while sending it, because only the password reset consults the flag.
    config.x.mail_enabled = ENV["MAIL_ENABLED"] == "true"

    # Configuration for the application, engines, and railties goes here.
    #
    # These settings can be overridden in specific environments using the files
    # in config/environments, which are processed later.
    #
    # config.time_zone = "Central Time (US & Canada)"
    # config.eager_load_paths << Rails.root.join("extras")
  end
end

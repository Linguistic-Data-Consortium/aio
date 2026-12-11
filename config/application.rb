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

    # Where Act it Out keeps the children's recordings, from AUDIO_STORAGE:
    #
    #   none (the default)  nowhere. A take's record (its page, trial, length
    #                       and file name) is saved; its audio stays in the
    #                       browser only until then, and in the tab's memory.
    #   local               with the record, through Active Storage, on the
    #                       server's disk (storage/) unless config/storage.yml
    #                       and active_storage.service say otherwise.
    #   s3                  from the browser straight to S3, as ugain does, with
    #                       a Cognito token from POST /token: needs
    #                       AUDIO_S3_BUCKET, COGNITO_POOL_ID, COGNITO_PROVIDER_NAME
    #                       and AWS_REGION. AUDIO_S3_PREFIX goes before each file
    #                       name in the bucket.
    #
    # See Take and app/javascript/act_it_out/recording.js.
    AUDIO_STORAGES = %w[ none local s3 ].freeze
    config.x.audio_storage = ENV.fetch("AUDIO_STORAGE", "none").presence || "none"
    unless AUDIO_STORAGES.include?(config.x.audio_storage)
      raise ArgumentError, "AUDIO_STORAGE must be one of #{AUDIO_STORAGES.join(', ')}, not #{config.x.audio_storage.inspect}"
    end
    config.x.audio_s3_bucket = ENV["AUDIO_S3_BUCKET"].presence
    config.x.audio_s3_prefix = ENV.fetch("AUDIO_S3_PREFIX", "act_it_out/")
    config.x.cognito_pool_id = ENV["COGNITO_POOL_ID"].presence
    config.x.cognito_provider_name = ENV["COGNITO_PROVIDER_NAME"].presence

    # Configuration for the application, engines, and railties goes here.
    #
    # These settings can be overridden in specific environments using the files
    # in config/environments, which are processed later.
    #
    # config.time_zone = "Central Time (US & Canada)"
    # config.eager_load_paths << Rails.root.join("extras")
  end
end

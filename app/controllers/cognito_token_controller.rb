# Short-lived S3 credentials for the browser, through Cognito, when Act it Out
# uploads takes straight to S3 (AUDIO_STORAGE=s3). From ugain's
# CognitoTokenController and its Authentication#get_credentials_from_cognito.
#
# lib/ldcjs/aws_helper.js posts here, without a CSRF token, as in ugain: the
# answer is a token for the signed-in user, which another site can't read.
#
# Needs the aws-sdk-cognitoidentity gem, COGNITO_POOL_ID, COGNITO_PROVIDER_NAME,
# AWS_REGION and AUDIO_S3_BUCKET. Without any of them it answers that S3 isn't
# configured, rather than failing.
class CognitoTokenController < ApplicationController
  skip_before_action :verify_authenticity_token

  def get_credentials
    return head(:forbidden) unless Current.user.act_it_out?
    unless self.class.configured?
      return render(json: { error: "S3 is not configured on this server" }, status: :service_unavailable)
    end
    render json: credentials_for(Current.user.id)
  end

  # Whether this instance sends takes to S3, and has what that needs.
  def self.configured?
    x = Rails.application.config.x
    x.audio_storage == "s3" && x.audio_s3_bucket && x.cognito_pool_id && x.cognito_provider_name &&
      ENV["AWS_REGION"].present? && gem_available?
  end

  def self.gem_available?
    require "aws-sdk-cognitoidentity"
    true
  rescue LoadError
    false
  end

  private
    # A Cognito token linked to the signed-in user, good for 15 minutes.
    def credentials_for(user_id)
      x = Rails.application.config.x
      params = {
        identity_pool_id: x.cognito_pool_id,
        logins: { x.cognito_provider_name => user_id.to_s },
        token_duration: 15 * 60
      }
      tmp = Aws::CognitoIdentity::Client.new.get_open_id_token_for_developer_identity(params).data.to_h
      tok = {
        identityId: tmp[:identity_id],
        logins: { "cognito-identity.amazonaws.com": tmp[:token] }
      }
      { tok:, region: ENV["AWS_REGION"] }
    end
end

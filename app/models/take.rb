# One recording in a reading session: a page, one trial of it, named as Xin's
# makeFilename names it. The row is made once the server has the take.
#
# Its audio is kept as AUDIO_STORAGE says (config.x.audio_storage):
#
#   none (the default)  not at all: attaching audio, or naming an S3 key, is refused
#   local               attached, through Active Storage
#   s3                  in S3, where the browser put it: s3_key is s3://<bucket>/<key>
class Take < ApplicationRecord
  PAGES = %w[ warmup listen yourturn readagain questions ].freeze

  belongs_to :reading_session
  has_one_attached :audio

  validates :page, inclusion: { in: PAGES }
  validates :trial, numericality: { only_integer: true, greater_than: 0 }
  validates :filename, presence: true, uniqueness: { scope: :reading_session_id }
  validates :s3_key, format: { with: %r{\As3://[^/]+/.+\z} }, allow_nil: true
  validate :audio_only_as_configured

  def self.audio_storage
    Rails.application.config.x.audio_storage
  end

  private
    def audio_only_as_configured
      if audio.attached? && self.class.audio_storage != "local"
        errors.add(:audio, "isn't stored on this instance (AUDIO_STORAGE is #{self.class.audio_storage})")
      end
      if s3_key.present? && self.class.audio_storage != "s3"
        errors.add(:s3_key, "isn't used on this instance (AUDIO_STORAGE is #{self.class.audio_storage})")
      end
    end
end

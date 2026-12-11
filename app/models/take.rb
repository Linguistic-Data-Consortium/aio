# One recording in a reading session: a page, one trial of it, named as Xin's
# makeFilename names it. The row is made once the server has the take.
#
# Its audio is kept only where config.x.store_audio is on (STORE_AUDIO=true),
# through Active Storage. Off by default: the take is recorded, but its audio
# isn't stored anywhere, and attaching any is refused.
class Take < ApplicationRecord
  PAGES = %w[ warmup listen yourturn readagain questions ].freeze

  belongs_to :reading_session
  has_one_attached :audio

  validates :page, inclusion: { in: PAGES }
  validates :trial, numericality: { only_integer: true, greater_than: 0 }
  validates :filename, presence: true, uniqueness: { scope: :reading_session_id }
  validate :audio_only_where_stored

  def self.store_audio?
    Rails.application.config.x.store_audio
  end

  private
    def audio_only_where_stored
      return if !audio.attached? || self.class.store_audio?
      errors.add(:audio, "isn't stored on this instance (STORE_AUDIO is off)")
    end
end

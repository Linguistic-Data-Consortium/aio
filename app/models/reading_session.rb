# One child's run through one version of Act it Out: Xin Wei's session, from
# her start screen to Next Child. A reload carries on the same one. In the
# place of ugain's kit.
#
# Reader IDs are made as ugain makes them: her code makes the session code,
# PIGS-<UTC time>-<four random characters> (makeSessionId), and the reader ID
# is those last four characters. No child's name is kept anywhere, for the IRB.
class ReadingSession < ApplicationRecord
  VERSIONS = %w[ a b ].freeze
  SESSION_CODE = /\APIGS-\d{14}-[A-Z0-9]{4}\z/

  belongs_to :user
  has_many :takes, dependent: :destroy
  has_many :answers, dependent: :destroy
  has_many :events, class_name: "ReadingSessionEvent", dependent: :destroy

  before_validation :set_reader_id

  validates :version, inclusion: { in: VERSIONS }
  validates :session_code, presence: true, uniqueness: true, format: { with: SESSION_CODE }
  validates :reader_id, presence: true

  scope :finished, -> { where.not(finished_at: nil) }
  scope :in_progress, -> { where(finished_at: nil) }

  def finished?
    finished_at.present?
  end

  def finish!
    update!(finished_at: Time.current) unless finished?
  end

  # The answer that stands for each question: the latest given.
  def current_answers
    answers.order(:id).each_with_object({}) { |a, h| h[a.question] = a.value }
  end

  private
    def set_reader_id
      self.reader_id = session_code.to_s.split("-").last if reader_id.blank? && session_code.present?
    end
end

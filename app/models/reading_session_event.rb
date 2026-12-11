# One entry in a reading session's event log: what Xin's logEvent records,
# each page, word, story page and question shown, each answer, each recording
# started and stopped.
class ReadingSessionEvent < ApplicationRecord
  belongs_to :reading_session

  validates :event_type, :occurred_at, presence: true
end

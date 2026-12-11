# One answer given in a reading session. Only ever added: a changed answer is
# a new row, and the latest for a question is the one that stands
# (ReadingSession#current_answers).
class Answer < ApplicationRecord
  belongs_to :reading_session

  validates :question, :value, presence: true
end

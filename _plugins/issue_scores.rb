# Turns the story marks in _data/issue_scores/<issue>.json into what the bias pages draw.
# Scoring rules: ISSUE_SCORING.md. Nothing is placed on a scale with too little evidence.
#
# Sets site.data.issue_views, one per issue:
#   outlets  [{ id, name, count, pos, from, width, summary, stories }]  placed outlets, low end first
#   thin     [{ id, name, count }]                                      tested, but not enough evidence
#   events   [{ name, date, stories }]                                  newest first
# and site.data.fingerprints[outlet id] = [{ issue, entry or nil }]
# and site.data.issue_checks = { stories, marks, same (percent), opposite }: how often the two scorers agreed.
# A story's score is the average of both scorers. Stories with `left_out` are ignored.

module Jekyll
  class IssueScores < Generator
    safe true
    priority :high

    MARKS = %w[voices scrutiny words context].freeze
    MIN_STORIES = 5
    MIN_EVENTS = 2

    def percent(score)
      ((score + 1) * 50).round(1).clamp(0, 100)
    end

    def summary(issue, mean)
      return 'Near the middle' if mean.abs < 0.15

      end_name = mean.negative? ? issue['low'] : issue['high']
      mean.abs >= 0.5 ? end_name : "Slightly: #{end_name.sub(/\A./, &:downcase)}"
    end

    def generate(site)
      names = (site.data['outlets'] || []).to_h { |o| [o['id'], o['name']] }
      scores = site.data['issue_scores'] || {}
      prints = Hash.new { |h, k| h[k] = [] }
      pairs = []

      site.data['issue_views'] = (site.data['issues'] || []).map do |issue|
        all = (scores[issue['id']] || []).uniq { |s| s['url'] }
        stories = all.reject { |s| s['left_out'] }.select do |s|
          next true if names[s['outlet']] && [s, s['second'] || s].all? { |x| MARKS.all? { |m| [-1, 0, 1].include?(x[m]) } }

          Jekyll.logger.warn 'Issue scores:', "#{issue['id']}: skipped #{s['url']} (unknown outlet or bad mark)"
          false
        end
        stories = stories.map do |s|
          second = s['second'] || s
          MARKS.each { |m| pairs << [s[m], second[m]] } if s['second']
          score = MARKS.sum { |m| s[m] + second[m] } / 8.0
          s.merge('name' => names[s['outlet']], 'score' => score, 'pos' => percent(score), 'reads' => summary(issue, score))
        end

        entries = stories.group_by { |s| s['outlet'] }.map do |id, list|
          mean = list.sum { |s| s['score'] } / list.size
          spread = Math.sqrt(list.sum { |s| (s['score'] - mean)**2 } / list.size)
          from = percent(mean - spread)
          { 'id' => id, 'name' => names[id], 'count' => list.size, 'events' => list.map { |s| s['event'] }.uniq.size,
            'mean' => mean, 'pos' => percent(mean), 'from' => from, 'width' => (percent(mean + spread) - from).round(1),
            'summary' => summary(issue, mean), 'stories' => list.sort_by { |s| s['date'].to_s }.reverse }
        end
        placed, thin = entries.partition { |e| e['count'] >= MIN_STORIES && e['events'] >= MIN_EVENTS }
        placed.sort_by! { |e| [e['mean'], e['name']] }
        placed.each { |e| prints[e['id']] << { 'issue' => issue, 'entry' => e } }
        thin.each { |e| prints[e['id']] << { 'issue' => issue, 'entry' => nil } }

        events = stories.group_by { |s| s['event'] }.map do |name, list|
          { 'name' => name, 'date' => list.map { |s| s['date'].to_s }.max, 'stories' => list.sort_by { |s| [s['score'], s['name']] },
            'outlets' => list.map { |s| s['outlet'] }.uniq.size }
        end
        issue.merge('outlets' => placed, 'thin' => thin, 'story_count' => stories.size,
                    'events' => events.select { |e| e['outlets'] >= 3 }.sort_by { |e| e['date'] }.reverse)
      end
      site.data['fingerprints'] = prints.to_h
      return if pairs.empty?

      site.data['issue_checks'] = { 'marks' => pairs.size, 'stories' => pairs.size / 4,
                                    'same' => (pairs.count { |a, b| a == b } * 100.0 / pairs.size).round,
                                    'opposite' => pairs.count { |a, b| a * b == -1 } }
    end
  end
end

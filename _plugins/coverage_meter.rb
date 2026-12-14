# Works out each article's coverage meter at build time.
#
# Every story is checked against the same 15-outlet panel (`panel:` in
# _data/outlets.yml). An article's `coverage:` front matter lists which of them ran
# the story. Because the panel is fixed, the result describes who covered the story
# rather than which sources the writer happened to pick.
#
# Sets page.meter: { left/center/right => { found, total, cells }, label, links }

module Jekyll
  class CoverageMeter < Generator
    safe true
    priority :high

    SIDES = %w[left center right].freeze
    MIN_FOUND = 3

    def self.label(left, right, found)
      return 'Too little coverage to call' if found < MIN_FOUND

      gap = right - left
      return 'Covered evenly by left and right' if gap.abs <= 1

      side = gap.positive? ? 'right' : 'left'
      gap.abs >= 4 ? "Covered almost only by the #{side}" : "Covered more by the #{side}"
    end

    def generate(site)
      outlets = (site.data['outlets'] || []).to_h { |o| [o['id'], o] }
      panel = outlets.values.select { |o| o['panel'] }

      site.collections['articles'].docs.each do |doc|
        next unless doc.data['coverage'].is_a?(Array)

        links = doc.data['coverage'].filter_map do |c|
          outlet = outlets[c['outlet']]
          unless outlet && outlet['panel']
            Jekyll.logger.warn 'Coverage:', "#{doc.relative_path}: '#{c['outlet']}' is not a panel outlet"
            next
          end
          c.merge('name' => outlet['name'], 'panel' => outlet['panel'])
        end.uniq { |c| c['outlet'] }

        meter = SIDES.to_h do |side|
          total = panel.count { |o| o['panel'] == side }
          found = links.count { |c| c['panel'] == side }
          [side, { 'found' => found, 'total' => total, 'cells' => Array.new(total) { |i| i < found } }]
        end
        meter['label'] = self.class.label(meter['left']['found'], meter['right']['found'], links.size)
        meter['links'] = links
        doc.data['meter'] = meter
      end
    end
  end
end

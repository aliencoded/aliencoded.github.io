# Articles with `unverified:` in their front matter get "Unverified:" in front of their summary,
# so the warning also shows on cards, in search, in the feed and in link previews.
# The notice on the article itself is in _includes/unverified-notice.html.
Jekyll::Hooks.register :site, :post_read do |site|
  site.collections["articles"].docs.each do |doc|
    next unless doc.data["unverified"]

    doc.data["excerpt"] = "Unverified: #{doc.data['excerpt']}"
  end
end

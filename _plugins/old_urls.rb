# Redirects for renamed articles. List previous paths in an article's front matter:
#   old_urls: [/articles/old-slug/]
# Each becomes a small page that forwards to the article, so old links keep working.

module Jekyll
  class OldUrls < Generator
    safe true
    priority :low

    def generate(site)
      site.collections['articles'].docs.each do |doc|
        Array(doc.data['old_urls']).each do |old|
          page = PageWithoutAFile.new(site, site.source, old.delete_prefix('/'), 'index.html')
          target = "#{site.config['url']}#{site.config['baseurl']}#{doc.url}"
          path = "#{site.config['baseurl']}#{doc.url}"
          page.data['sitemap'] = false
          page.data['layout'] = nil
          page.content = <<~HTML
            <!DOCTYPE html>
            <html lang="en"><head><meta charset="utf-8"><title>Moved</title>
            <link rel="canonical" href="#{target}">
            <meta name="robots" content="noindex">
            <meta http-equiv="refresh" content="0; url=#{path}">
            </head><body><a href="#{path}">This article has moved.</a></body></html>
          HTML
          site.pages << page
        end
      end
    end
  end
end

const setMeta = (key, attr, content, extra = {}) => {
  let element = document.head.querySelector(`meta[${key}="${extra.name || extra.property}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(key, extra.name || extra.property);
    if (extra.name) element.setAttribute('name', extra.name);
    if (extra.property) element.setAttribute('property', extra.property);
    document.head.appendChild(element);
  }
  element.setAttribute(attr, content);
};

export const setPageSeo = ({ title, description, image, url, type = 'website', jsonLd }) => {
  if (title) document.title = title;
  if (description) {
    setMeta('name', 'content', description, { name: 'description' });
    setMeta('property', 'content', description, { property: 'og:description' });
  }
  if (image) {
    setMeta('property', 'content', image, { property: 'og:image' });
  }
  const pageUrl = url || (typeof window !== 'undefined' ? window.location.href : '');
  if (pageUrl) {
    setMeta('property', 'content', pageUrl, { property: 'og:url' });
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', pageUrl);
  }
  if (title) setMeta('property', 'content', title, { property: 'og:title' });
  if (image) setMeta('name', 'content', image, { name: 'twitter:image' });
  setMeta('property', 'content', type, { property: 'og:type' });

  if (jsonLd) {
    let script = document.getElementById('seo-jsonld');
    if (!script) {
      script = document.createElement('script');
      script.id = 'seo-jsonld';
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(jsonLd);
  }
};

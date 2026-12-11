import {readFile} from 'node:fs/promises';
import path from 'node:path';

const pages = {
  'paid-media': {
    title: 'Paid Media Intelligence for Meta Ads',
    description: 'Research UK Meta advertisers. Browse active and archived ads, compare creative formats and analyse the messaging brands use.',
    heading: 'Paid Media Intelligence',
  },
  'google-ads': {
    title: 'Google Ads',
    description: 'Research UK Google ads by advertiser, website, platform and format.',
    heading: 'Google Ads',
  },
  'organic-social': {
    title: 'Organic Social Intelligence for Instagram',
    description: 'Explore public Instagram posts from eligible professional accounts. Review posting frequency, content formats and visible likes and comments.',
    heading: 'Organic Social Intelligence',
  },
} as const;

export async function GET(_request: Request, {params}: {params: Promise<{area: string}>}) {
  const {area} = await params;
  if (!Object.hasOwn(pages, area)) return new Response(null, {status:404});
  const page = pages[area as keyof typeof pages];
  const canonical = 'https://adsnoop.co.uk/' + area;
  const title = page.title + ' | AdSnoop';
  const shell = await readFile(path.join(process.cwd(), 'public/live/index.html'), 'utf8');
  const html = shell
    .replace(/<title>[^<]+<\/title>/, '<title>' + title + '</title>')
    .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]+/, '$1' + page.description)
    .replace(/(<meta (?:property|name)="(?:og:title|twitter:title)" content=")[^"]+/g, '$1' + title)
    .replace(/(<meta (?:property|name)="(?:og:description|twitter:description)" content=")[^"]+/g, '$1' + page.description)
    .replace(/(<link rel="canonical" href=")[^"]+/, '$1' + canonical)
    .replace(/(<meta property="og:url" content=")[^"]+/, '$1' + canonical)
    .replace('<body', '<body data-workspace="' + area + '"')
    .replace('<h1 id="workspace-hero-title" hidden></h1>', '<h1 id="workspace-hero-title">' + page.heading + '</h1>')
    .replace('<p id="workspace-hero-description" class="hero-desc" hidden></p>', '<p id="workspace-hero-description" class="hero-desc">' + page.description + '</p>');
  return new Response(html, {headers:{'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'public, max-age=300'}});
}

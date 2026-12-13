/**
 * Every manageable content type described once. The generic list screen, the
 * generic form and the save action all read these definitions, so adding a
 * field is one entry here plus a column in schema.ts.
 */

export type FieldType =
  | 'text' | 'textarea' | 'richtext' | 'slug' | 'url' | 'number' | 'range'
  | 'select' | 'checkbox' | 'date' | 'datetime' | 'color' | 'image' | 'file' | 'audio'
  | 'icon' | 'dimensions' | 'pages';

/** Dropdowns filled from another table rather than a fixed list. */
export type RelationKey = 'categories' | 'political_sections' | 'tech_collections' | 'tech_links';

export type Field = {
  type: FieldType;
  label: string;
  hint?: string;
  required?: boolean;
  full?: boolean;
  rows?: number;
  min?: number;
  max?: number;
  from?: string;
  folder?: string;
  options?: Record<string, string> | RelationKey;
  default?: string | number | boolean;
  group?: 'seo';
  /** Shown in front of the input, e.g. the address the text will live at. */
  prefix?: string;
  /** Sits on a line of its own, close to the field above. */
  placeholder?: string;
};

export type ListColumn = {
  key: string;
  label: string;
  type?: 'text' | 'chip' | 'status' | 'bool' | 'toggle' | 'meter' | 'date' | 'number' | 'mono' | 'thumb' | 'duration';
  primary?: boolean;
  viewPath?: string;
};

export type ResourceDef = {
  table: string;
  label: string;
  singular: string;
  icon: string;
  group: string;
  order: string;
  search?: string[];
  toggle?: string;
  list: ListColumn[];
  fields: Record<string, Field>;
};

export const ICON_CHOICES = [
  'sparkle', 'code', 'graduation', 'layers', 'mic', 'compass', 'globe', 'briefcase',
  'award', 'heart', 'users', 'clock', 'mail', 'phone', 'pin', 'star', 'quote', 'tag', 'eye', 'check',
] as const;

export const RESOURCES: Record<string, ResourceDef> = {
  posts: {
    table: 'posts', label: 'Blog posts', singular: 'Post', icon: 'quote', group: 'Blog',
    order: 'published_at DESC NULLS LAST, id DESC',
    search: ['title', 'excerpt', 'tags'],
    list: [
      { key: 'title', label: 'Title', primary: true, viewPath: 'blog' },
      { key: 'category_name', label: 'Category', type: 'chip' },
      { key: 'status', label: 'Status', type: 'status' },
      { key: 'views', label: 'Views', type: 'number' },
      { key: 'read_seconds', label: 'Read time', type: 'duration' },
      { key: 'published_at', label: 'Published', type: 'date' },
    ],
    fields: {
      title: { type: 'text', label: 'Title', required: true, full: true },
      slug: { type: 'slug', label: 'URL slug', from: 'title', hint: 'Leave empty and it is made from the title.' },
      category_id: { type: 'select', label: 'Category', options: 'categories' },
      excerpt: { type: 'textarea', label: 'Short summary', rows: 3, full: true, hint: 'Shown on cards and in search results. Around 25 words. Leave empty and one is written for you.' },
      content: { type: 'richtext', label: 'Article', full: true, required: true },
      cover_image: { type: 'image', label: 'Cover image', folder: 'posts' },
      tags: { type: 'text', label: 'Tags', hint: 'Comma separated, e.g. teaching, web, nepal' },
      status: { type: 'select', label: 'Status', default: 'draft', options: { draft: 'Draft', published: 'Published' } },
      published_at: { type: 'datetime', label: 'Publish date', hint: 'A future date keeps the post hidden until then.' },
      is_featured: { type: 'checkbox', label: 'Feature this post on the home page' },
      allow_comments: { type: 'checkbox', label: 'Allow comments', default: true },
      meta_title: { type: 'text', label: 'SEO title', group: 'seo', hint: 'Only if it should differ from the title.' },
      meta_description: { type: 'textarea', label: 'SEO description', rows: 2, full: true, group: 'seo' },
    },
  },

  categories: {
    table: 'categories', label: 'Categories', singular: 'Category', icon: 'tag', group: 'Blog',
    order: 'sort_order ASC, name ASC',
    list: [
      { key: 'name', label: 'Name', primary: true },
      { key: 'slug', label: 'Slug', type: 'mono' },
      { key: 'post_count', label: 'Posts', type: 'number' },
      { key: 'sort_order', label: 'Order', type: 'number' },
    ],
    fields: {
      name: { type: 'text', label: 'Name', required: true },
      slug: { type: 'slug', label: 'URL slug', from: 'name' },
      description: { type: 'textarea', label: 'Description', rows: 2, full: true },
      color: { type: 'color', label: 'Colour', default: '#2563eb' },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
    },
  },

  experiences: {
    table: 'experiences', label: 'Experience pipeline', singular: 'Experience entry',
    icon: 'briefcase', group: 'Profile',
    order: 'is_current DESC, start_date DESC NULLS LAST, sort_order ASC',
    search: ['role', 'organization'], toggle: 'enabled',
    list: [
      { key: 'role', label: 'Role', primary: true },
      { key: 'organization', label: 'Organisation' },
      { key: 'track', label: 'Track', type: 'chip' },
      { key: 'period', label: 'Period' },
      { key: 'enabled', label: 'Visible', type: 'toggle' },
    ],
    fields: {
      role: { type: 'text', label: 'Role or title', required: true, full: true },
      organization: { type: 'text', label: 'Organisation' },
      organization_url: { type: 'url', label: 'Organisation website' },
      location: { type: 'text', label: 'Location' },
      track: {
        type: 'select', label: 'Track', default: 'work',
        options: { work: 'Work', education: 'Education', volunteer: 'Volunteer', award: 'Award' },
        hint: 'Groups the entry on the Experience page.',
      },
      employment_type: { type: 'text', label: 'Type', hint: "Full-time, Freelance, Volunteer, Bachelor's degree…" },
      start_date: { type: 'date', label: 'Start date' },
      end_date: { type: 'date', label: 'End date', hint: 'Leave empty if this is current.' },
      is_current: { type: 'checkbox', label: 'This is my current role' },
      summary: { type: 'textarea', label: 'Summary', rows: 3, full: true },
      highlights: { type: 'textarea', label: 'Key points', rows: 5, full: true, hint: 'One per line. Each becomes a ticked bullet.' },
      logo: { type: 'image', label: 'Organisation logo', folder: 'logos' },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
      enabled: { type: 'checkbox', label: 'Show on the website', default: true },
    },
  },

  skills: {
    table: 'skills', label: 'Skills', singular: 'Skill', icon: 'sparkle', group: 'Profile',
    order: 'sort_order ASC, id ASC', toggle: 'enabled',
    list: [
      { key: 'name', label: 'Skill', primary: true },
      { key: 'category', label: 'Group', type: 'chip' },
      { key: 'level', label: 'Level', type: 'meter' },
      { key: 'enabled', label: 'Visible', type: 'toggle' },
    ],
    fields: {
      name: { type: 'text', label: 'Skill', required: true },
      category: { type: 'text', label: 'Group', default: 'General', hint: 'Skills sharing a group are shown in one column.' },
      level: { type: 'range', label: 'Proficiency', default: 70 },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
      enabled: { type: 'checkbox', label: 'Show on the website', default: true },
    },
  },

  services: {
    table: 'services', label: 'Services', singular: 'Service', icon: 'layers', group: 'Content',
    order: 'sort_order ASC, id ASC', toggle: 'enabled',
    list: [
      { key: 'title', label: 'Service', primary: true },
      { key: 'icon', label: 'Icon', type: 'mono' },
      { key: 'sort_order', label: 'Order', type: 'number' },
      { key: 'enabled', label: 'Visible', type: 'toggle' },
    ],
    fields: {
      title: { type: 'text', label: 'Title', required: true, full: true },
      summary: { type: 'textarea', label: 'Summary', rows: 3, full: true },
      bullets: { type: 'textarea', label: 'What it includes', rows: 4, full: true, hint: 'One per line.' },
      icon: { type: 'icon', label: 'Icon' },
      price_note: { type: 'text', label: 'Note', hint: 'Optional, e.g. "From NPR 15,000" or "Free first session".' },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
      enabled: { type: 'checkbox', label: 'Show on the website', default: true },
    },
  },

  projects: {
    table: 'projects', label: 'Projects', singular: 'Project', icon: 'code', group: 'Content',
    order: 'is_featured DESC, sort_order ASC, id DESC',
    search: ['title', 'summary', 'tech'], toggle: 'enabled',
    list: [
      { key: 'title', label: 'Project', primary: true, viewPath: 'projects' },
      { key: 'category', label: 'Type', type: 'chip' },
      { key: 'year', label: 'Year' },
      { key: 'is_featured', label: 'Featured', type: 'bool' },
      { key: 'enabled', label: 'Visible', type: 'toggle' },
    ],
    fields: {
      title: { type: 'text', label: 'Title', required: true, full: true },
      slug: { type: 'slug', label: 'URL slug', from: 'title' },
      summary: { type: 'textarea', label: 'Short summary', rows: 3, full: true },
      description: { type: 'richtext', label: 'Full write-up', full: true },
      image: { type: 'image', label: 'Cover image', folder: 'projects' },
      category: { type: 'text', label: 'Type', hint: 'Education, Business, Training…' },
      tech: { type: 'text', label: 'Built with', hint: 'Comma separated.' },
      client: { type: 'text', label: 'Client' },
      year: { type: 'text', label: 'Year' },
      live_url: { type: 'url', label: 'Live URL' },
      repo_url: { type: 'url', label: 'Source code URL' },
      is_featured: { type: 'checkbox', label: 'Feature on the home page' },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
      enabled: { type: 'checkbox', label: 'Show on the website', default: true },
    },
  },

  certifications: {
    table: 'certifications', label: 'Certifications', singular: 'Certification',
    icon: 'award', group: 'Profile',
    order: 'sort_order ASC, issue_date DESC NULLS LAST', toggle: 'enabled',
    list: [
      { key: 'title', label: 'Title', primary: true },
      { key: 'issuer', label: 'Issued by' },
      { key: 'issue_date', label: 'Date', type: 'date' },
      { key: 'enabled', label: 'Visible', type: 'toggle' },
    ],
    fields: {
      title: { type: 'text', label: 'Title', required: true, full: true },
      issuer: { type: 'text', label: 'Issued by' },
      issue_date: { type: 'date', label: 'Date issued' },
      credential_id: { type: 'text', label: 'Credential ID' },
      credential_url: { type: 'url', label: 'Credential URL' },
      image: { type: 'image', label: 'Certificate image', folder: 'certificates' },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
      enabled: { type: 'checkbox', label: 'Show on the website', default: true },
    },
  },

  testimonials: {
    table: 'testimonials', label: 'Testimonials', singular: 'Testimonial',
    icon: 'quote', group: 'Content', order: 'sort_order ASC, id ASC', toggle: 'enabled',
    list: [
      { key: 'name', label: 'Person', primary: true },
      { key: 'organization', label: 'Organisation' },
      { key: 'rating', label: 'Rating', type: 'number' },
      { key: 'enabled', label: 'Visible', type: 'toggle' },
    ],
    fields: {
      name: { type: 'text', label: 'Name', required: true },
      role: { type: 'text', label: 'Their role' },
      organization: { type: 'text', label: 'Organisation' },
      quote: { type: 'textarea', label: 'What they said', rows: 4, full: true, required: true },
      photo: { type: 'image', label: 'Photo', folder: 'people' },
      rating: { type: 'number', label: 'Stars (0–5)', default: 5, min: 0, max: 5 },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
      enabled: { type: 'checkbox', label: 'Show on the website', default: false },
    },
  },

  political_sections: {
    table: 'political_sections', label: 'Page sections', singular: 'Section',
    icon: 'compass', group: 'Political', order: 'sort_order ASC, id ASC',
    search: ['title', 'subtitle', 'body'], toggle: 'enabled',
    list: [
      { key: 'number', label: 'No.', type: 'mono' },
      { key: 'title', label: 'Section', primary: true },
      { key: 'image', label: 'Image', type: 'thumb' },
      { key: 'sort_order', label: 'Order', type: 'number' },
      { key: 'enabled', label: 'Live', type: 'toggle' },
    ],
    fields: {
      number: { type: 'text', label: 'Number', hint: 'Shown large beside the heading, for example 01.' },
      title: { type: 'text', label: 'Heading', required: true, full: true },
      subtitle: { type: 'text', label: 'Standfirst', full: true,
                  hint: 'One line under the heading. Optional.' },
      body: { type: 'richtext', label: 'Text', full: true, required: true },
      figures: {
        type: 'textarea', label: 'Figures', rows: 4, full: true,
        hint: 'One per line as number | label, for example  ५००+ | रक्तदान सहयोग. Shown as cards above the text.',
      },
      image: { type: 'image', label: 'Section picture', folder: 'political', full: true,
               hint: 'Optional. Sits beside or above the text, as chosen below.' },
      image_side: {
        type: 'select', label: 'Picture position', default: 'full',
        options: {
          full: 'Across the top, full width',
          left: 'Beside the text, on the left',
          right: 'Beside the text, on the right',
        },
      },
      audio: { type: 'audio', label: 'Recorded reading', folder: 'political',
               hint: 'Optional recording — MP3, M4A, MP4, WAV, OGG or a voice memo off your phone. Without one the listen button reads the text aloud in the browser.' },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
      enabled: { type: 'checkbox', label: 'Show this section', default: true },
    },
  },

  political_slides: {
    table: 'political_slides', label: 'Hero slider', singular: 'Slide',
    icon: 'eye', group: 'Political', order: 'sort_order ASC, id ASC',
    search: ['caption'], toggle: 'enabled',
    list: [
      { key: 'image', label: 'Photo', type: 'thumb' },
      { key: 'caption', label: 'Caption', primary: true },
      { key: 'sort_order', label: 'Order', type: 'number' },
      { key: 'enabled', label: 'Live', type: 'toggle' },
    ],
    fields: {
      image: { type: 'image', label: 'Photo', folder: 'political', required: true, full: true,
               hint: 'Shown in the slider at the top of the political page. Up to ten works well.' },
      dimensions: { type: 'dimensions', label: 'Dimensions' },
      caption: { type: 'text', label: 'Caption', full: true,
                 hint: 'Shown across the bottom of the photo. Optional.' },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
      enabled: { type: 'checkbox', label: 'Show this slide', default: true },
    },
  },

  political_photos: {
    table: 'political_photos', label: 'Section photos', singular: 'Section photo',
    icon: 'eye', group: 'Political', order: 'sort_order ASC, id DESC',
    search: ['caption'], toggle: 'enabled',
    list: [
      { key: 'image', label: 'Photo', type: 'thumb' },
      { key: 'caption', label: 'Caption', primary: true },
      { key: 'sort_order', label: 'Order', type: 'number' },
      { key: 'enabled', label: 'Live', type: 'toggle' },
    ],
    fields: {
      image: { type: 'image', label: 'Photo', folder: 'political', required: true, full: true,
               hint: 'Shown in a column under the section you choose below, further down the political page. Not the picture used when the link is shared — that is Settings → Political page → Share picture.' },
      dimensions: { type: 'dimensions', label: 'Dimensions' },
      section_id: { type: 'select', label: 'Section', options: 'political_sections',
                    hint: 'Which section of the political page this photo belongs under.' },
      caption: { type: 'text', label: 'Caption', full: true,
                 hint: 'Shown under the photo. Optional.' },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
      enabled: { type: 'checkbox', label: 'Show this photo', default: true },
    },
  },

  tech_links: {
    table: 'tech_links', label: 'Posts & links', singular: 'Post',
    icon: 'quote', group: 'Simplified Tech',
    order: 'published_at DESC NULLS LAST, id DESC',
    search: ['title', 'title_ne', 'summary'],
    list: [
      { key: 'cover_image', label: 'Cover', type: 'thumb' },
      { key: 'title', label: 'Title', primary: true, viewPath: 'tech' },
      { key: 'collection_name', label: 'Category', type: 'chip' },
      { key: 'slug', label: 'Link', type: 'mono' },
      { key: 'block_count', label: 'Copy blocks', type: 'number' },
      { key: 'status', label: 'Status', type: 'status' },
      { key: 'views', label: 'Views', type: 'number' },
      { key: 'copies', label: 'Copies', type: 'number' },
      { key: 'published_at', label: 'Published', type: 'date' },
    ],
    fields: {
      title: { type: 'text', label: 'Title (English)', required: true, full: true },
      slug: { type: 'slug', label: 'Post link', from: 'title', full: true, prefix: '/tech/', placeholder: 'wifi-speed-prompt',
              hint: 'Type your own link — letters, numbers and hyphens, e.g. wifi-speed-prompt. Leave empty and it is made from the title.' },
      short_link: { type: 'text', label: 'Short link (optional)', full: true, prefix: '/', placeholder: 'wifi',
                    hint: 'A short address for reels and bios, e.g. wifi → bikeshadhikari.com.np/wifi opens this post. Must not be the name of an existing page.' },
      title_ne: { type: 'text', label: 'Title (नेपाली)', full: true,
                  hint: 'Leave empty and the English title is shown to Nepali readers too. The same goes for every नेपाली field.' },
      collection_id: { type: 'select', label: 'Category', options: 'tech_collections',
                       hint: 'e.g. AI Prompts, Software Installation Guides, New Tools. Add or rename them under Simplified Tech → Categories.' },
      kicker: { type: 'text', label: 'Small label (English)', hint: 'One or two words above the title, e.g. Speed, Prompt, Tool.' },
      kicker_ne: { type: 'text', label: 'Small label (नेपाली)' },
      badge: { type: 'text', label: 'Badge', hint: 'A tag on the card, e.g. FREE or NEW. Optional.' },
      cover_image: { type: 'image', label: 'Cover image', folder: 'tech', full: true,
                     hint: 'Square works best (1080×1080). Used on cards, the hero and when the link is shared.' },
      summary: { type: 'textarea', label: 'Short description (English)', rows: 3, full: true,
                 hint: 'Two lines under the title, and the text that slides over the card on hover.' },
      summary_ne: { type: 'textarea', label: 'Short description (नेपाली)', rows: 3, full: true },
      content: { type: 'richtext', label: 'Article (English)', full: true,
                 hint: 'Optional. Write a full blog post here. Any code block gets its own Copy button.' },
      content_ne: { type: 'richtext', label: 'Article (नेपाली)', full: true },
      external_url: { type: 'url', label: 'Main link', hint: 'Optional. A tool, download or page this post points to.' },
      external_label: { type: 'text', label: 'Main link button text', hint: 'e.g. Open the tool. Leave empty for “Open the link”.' },
      video_url: { type: 'url', label: 'Video link', hint: 'Optional. The reel, short or YouTube video this came from.' },
      status: { type: 'select', label: 'Status', default: 'published', options: { draft: 'Draft', published: 'Published' } },
      published_at: { type: 'datetime', label: 'Publish date', hint: 'A future date keeps it hidden until then.' },
      is_featured: { type: 'checkbox', label: 'Pin as the big hero card',
                     hint: 'Off: the newest post takes the big card. On: this one does, until another newer one is pinned.' },
      meta_description: { type: 'textarea', label: 'SEO description', rows: 2, full: true, group: 'seo' },
    },
  },

  tech_blocks: {
    table: 'tech_blocks', label: 'Copy blocks', singular: 'Copy block',
    icon: 'code', group: 'Simplified Tech', order: 'link_id DESC, sort_order ASC, id ASC',
    search: ['title', 'body', 'title_ne'], toggle: 'enabled',
    list: [
      { key: 'title', label: 'Block', primary: true },
      { key: 'link_title', label: 'Post', type: 'chip' },
      { key: 'label', label: 'Label', type: 'mono' },
      { key: 'sort_order', label: 'Order', type: 'number' },
      { key: 'enabled', label: 'Live', type: 'toggle' },
    ],
    fields: {
      link_id: { type: 'select', label: 'Post', options: 'tech_links', required: true,
                 hint: 'Which post this block appears in. Blocks are numbered 01, 02… in sort order.' },
      label: { type: 'text', label: 'Box label', default: 'Prompt', hint: 'Shown on the box: Prompt, Code, Command, Text…' },
      title: { type: 'text', label: 'Heading (English)', full: true, hint: 'e.g. The prompt from the reel' },
      title_ne: { type: 'text', label: 'Heading (नेपाली)', full: true },
      description: { type: 'textarea', label: 'Instruction (English)', rows: 2, full: true,
                     hint: 'One line telling the reader what to do with it.' },
      description_ne: { type: 'textarea', label: 'Instruction (नेपाली)', rows: 2, full: true },
      body: { type: 'textarea', label: 'Text to copy (English)', rows: 10, full: true, required: true,
              hint: 'Exactly what the Copy button copies. Line breaks are kept.' },
      body_ne: { type: 'textarea', label: 'Text to copy (नेपाली)', rows: 10, full: true,
                 hint: 'Optional. Leave empty and Nepali readers copy the English text.' },
      url: { type: 'url', label: 'Link', hint: 'Optional. Adds an Open button beside Copy.' },
      sort_order: { type: 'number', label: 'Sort order', default: 10 },
      enabled: { type: 'checkbox', label: 'Show this block', default: true },
    },
  },

  tech_collections: {
    table: 'tech_collections', label: 'Categories', singular: 'Category',
    icon: 'tag', group: 'Simplified Tech', order: 'sort_order ASC, id ASC',
    search: ['name', 'name_ne'], toggle: 'enabled',
    list: [
      { key: 'name', label: 'Category', primary: true, viewPath: 'tech/c' },
      { key: 'slug', label: 'Slug', type: 'mono' },
      { key: 'link_count', label: 'Posts', type: 'number' },
      { key: 'in_nav', label: 'In menu', type: 'bool' },
      { key: 'sort_order', label: 'Order', type: 'number' },
      { key: 'enabled', label: 'Live', type: 'toggle' },
    ],
    fields: {
      name: { type: 'text', label: 'Name (English)', required: true,
              hint: 'e.g. AI Prompts, Software Installation Guides, New Tools. Each gets its own page and row on the home page.' },
      name_ne: { type: 'text', label: 'Name (नेपाली)', hint: 'e.g. एआई प्रम्प्ट, सफ्टवेयर इन्स्टल गाइड, नयाँ टुल' },
      slug: { type: 'slug', label: 'URL slug', from: 'name' },
      description: { type: 'textarea', label: 'Description (English)', rows: 2, full: true },
      description_ne: { type: 'textarea', label: 'Description (नेपाली)', rows: 2, full: true },
      cover_image: { type: 'image', label: 'Cover image', folder: 'tech', full: true,
                     hint: 'Optional. Without one the collection uses its newest post’s cover.' },
      in_nav: { type: 'checkbox', label: 'Show in the Simplified Tech menu', default: true },
      sort_order: { type: 'number', label: 'Sort order', default: 10, hint: 'Lower numbers come first in the menu and on the home page.' },
      enabled: { type: 'checkbox', label: 'Show this category', default: true },
    },
  },

  social_rules: {
    table: 'social_rules', label: 'Comment automation', singular: 'Rule',
    icon: 'mail', group: 'Comment automation', order: 'sort_order ASC, id ASC',
    search: ['name', 'keywords', 'post_url'], toggle: 'enabled',
    list: [
      { key: 'name', label: 'Rule', primary: true },
      { key: 'platform', label: 'Platform' },
      { key: 'keywords', label: 'Keywords', type: 'mono' },
      { key: 'post_url', label: 'Post', type: 'mono' },
      { key: 'enabled', label: 'On', type: 'toggle' },
    ],
    fields: {
      name: { type: 'text', label: 'Name', required: true, full: true, hint: 'Just for you, e.g. "AI tools reel – send links".' },
      platform: { type: 'select', label: 'Platform', default: 'instagram',
                  options: { instagram: 'Instagram', facebook: 'Facebook Page', youtube: 'YouTube', tiktok: 'TikTok' },
                  hint: 'Make one rule per platform. YouTube and TikTok have no DMs, so only the public reply is sent there. Facebook works for Pages only, not personal profiles. Set up each platform under Connections.' },
      post_url: { type: 'url', label: 'Post link (leave empty for ALL posts)', full: true,
                  hint: 'Paste the reel, post or video link, e.g. https://www.instagram.com/reel/ABC123/, https://youtube.com/shorts/…, https://www.tiktok.com/@bikesh.adh/video/…, or the Facebook post link. Empty = every post, now and future.' },
      keywords: { type: 'textarea', label: 'Keywords', rows: 2, full: true, required: true,
                  hint: 'Comma separated, e.g. AI, link, prompt, लिङ्क. Any capitalisation; matched as a whole word.' },
      dm_text: { type: 'textarea', label: 'DM to send', rows: 5, full: true,
                 hint: 'Instagram and Facebook Page only: sent privately to the commenter (one DM per comment, within 7 days). {username} becomes their name.' },
      public_reply: { type: 'textarea', label: 'Public reply under the comment (optional)', rows: 2, full: true,
                      hint: 'e.g. "Sent you the link in DM 📩 {username}". Leave empty for none.' },
      sort_order: { type: 'number', label: 'Priority', default: 10, hint: 'Lower runs first. Post-specific rules always win over all-post rules.' },
      enabled: { type: 'checkbox', label: 'Rule is on', default: true },
    },
  },

  social_events: {
    table: 'social_events', label: 'Comment log', singular: 'Comment',
    icon: 'eye', group: 'Comment automation', order: 'created_at DESC',
    search: ['username', 'comment', 'result'],
    list: [
      { key: 'username', label: 'From', primary: true },
      { key: 'platform', label: 'Platform' },
      { key: 'comment', label: 'Comment' },
      { key: 'result', label: 'What happened', type: 'mono' },
      { key: 'created_at', label: 'When', type: 'date' },
    ],
    fields: {
      username: { type: 'text', label: 'From' },
      comment: { type: 'textarea', label: 'Comment', rows: 3, full: true },
      result: { type: 'text', label: 'What happened', full: true },
    },
  },

  notices: {
    table: 'notices', label: 'Pop-up notices', singular: 'Notice',
    icon: 'sparkle', group: 'Content', order: 'sort_order ASC, id DESC',
    search: ['title', 'body'], toggle: 'enabled',
    list: [
      { key: 'title', label: 'Title', primary: true },
      { key: 'image', label: 'Image', type: 'thumb' },
      { key: 'starts_at', label: 'From', type: 'date' },
      { key: 'ends_at', label: 'Until', type: 'date' },
      { key: 'sort_order', label: 'Order', type: 'number' },
      { key: 'enabled', label: 'Live', type: 'toggle' },
    ],
    fields: {
      title: { type: 'text', label: 'Title', full: true,
               hint: 'The heading on the notice. Leave empty to show the picture on its own.' },
      image: { type: 'image', label: 'Image', folder: 'notices', full: true,
               hint: 'Any size or shape. The whole picture is shown, never cropped.' },
      body: { type: 'textarea', label: 'Notice', rows: 4, full: true,
              hint: 'The message under the picture. Blank lines start a new paragraph.' },
      link_file: { type: 'file', label: 'Attach a PDF', folder: 'notices',
                   hint: 'Upload a document and the button opens it. Used in place of the link below.' },
      link_url: { type: 'url', label: 'Or link somewhere',
                  hint: 'Another website, or a page on this one such as /blog. Ignored when a PDF is attached.' },
      link_label: { type: 'text', label: 'Button text', default: 'Read more',
                    hint: 'Only used when a link is set.' },
      starts_at: { type: 'datetime', label: 'Show from',
                   hint: 'Leave empty to start immediately.' },
      ends_at: { type: 'datetime', label: 'Stop showing',
                 hint: 'Leave empty to keep showing until you switch it off.' },
      show_on: {
        type: 'select', label: 'Where it appears', default: 'home',
        options: {
          home: 'The home page only',
          all: 'Every page',
          pages: 'Only the pages I tick below',
        },
      },
      show_paths: { type: 'pages', label: 'Pages', full: true,
                    hint: 'Used only when "Only the pages I tick below" is chosen above.' },
      dismiss_once: { type: 'checkbox', label: 'Show each visitor once', default: true,
                      hint: 'On: it appears once and stays closed for that person. Off: it appears on every visit it is allowed on.' },
      sort_order: { type: 'number', label: 'Sort order', default: 0,
                    hint: 'When more than one notice is live, the lowest number wins.' },
      enabled: { type: 'checkbox', label: 'Show this notice', default: true },
    },
  },

  gallery: {
    table: 'gallery', label: 'Gallery', singular: 'Photo',
    icon: 'eye', group: 'Content', order: 'sort_order ASC, id DESC',
    search: ['title', 'caption'], toggle: 'enabled',
    list: [
      { key: 'title', label: 'Title', primary: true },
      { key: 'image', label: 'Photo', type: 'thumb' },
      { key: 'sort_order', label: 'Order', type: 'number' },
      { key: 'enabled', label: 'Visible', type: 'toggle' },
    ],
    fields: {
      image: { type: 'image', label: 'Photo', folder: 'gallery', required: true, full: true,
               hint: 'Any size or shape. The gallery arranges itself around whatever you upload.' },
      dimensions: { type: 'dimensions', label: 'Dimensions' },
      title: { type: 'text', label: 'Title', full: true,
               hint: 'Shown across the bottom of the photo when someone hovers over it.' },
      caption: { type: 'textarea', label: 'Caption', rows: 2, full: true,
                 hint: 'Optional second line, shown under the title.' },
      taken_at: { type: 'date', label: 'Date taken' },
      sort_order: { type: 'number', label: 'Sort order', default: 0,
                    hint: 'Lower numbers come first. Leave at 0 to keep newest first.' },
      enabled: { type: 'checkbox', label: 'Show in the gallery', default: true },
    },
  },

  highlights: {
    table: 'highlights', label: 'Key numbers', singular: 'Number',
    icon: 'star', group: 'Content', order: 'sort_order ASC, id ASC', toggle: 'enabled',
    list: [
      { key: 'label', label: 'Label', primary: true },
      { key: 'value', label: 'Value' },
      { key: 'suffix', label: 'Suffix' },
      { key: 'enabled', label: 'Visible', type: 'toggle' },
    ],
    fields: {
      label: { type: 'text', label: 'Label', required: true, full: true },
      value: { type: 'text', label: 'Number', required: true, hint: 'Digits only — it counts up on screen.' },
      suffix: { type: 'text', label: 'Suffix', hint: '+ or %' },
      icon: { type: 'icon', label: 'Icon' },
      sort_order: { type: 'number', label: 'Sort order', default: 0 },
      enabled: { type: 'checkbox', label: 'Show on the website', default: true },
    },
  },
};

export function getResource(name: string): ResourceDef | null {
  return Object.prototype.hasOwnProperty.call(RESOURCES, name) ? RESOURCES[name] : null;
}

export const RESOURCE_NAMES = Object.keys(RESOURCES);

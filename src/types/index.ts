export interface SiteConfig extends HeaderProps {
  title: string;
  description: string;
  lang: string;
  author: string;
  socialLinks: { text: string; href: string }[];
  socialImage: string;
  canonicalURL?: string;
}

export interface SiteContent {
  hero: HeroProps;
  leadershipExperience: ExperienceProps[];
  workExperience: ExperienceProps[];
  projects: ProjectProps[];
  about: AboutProps;
}

export interface HeroProps {
  name: string;
  specialty: string;
  summary: string;
  email: string;
  image?: string;
}

export interface ExperienceProps {
  company: string;
  companyUrl?: string;
  position: string;
  startDate: string;
  endDate: string;
  summary: string | string[];
}

export interface ProjectProps {
  name: string;
  summary: string;
  image: string;
  linkPreview?: string;
  linkSource?: string;
}

export interface TechStackItem {
  name: string;
  description?: string;
  icon: string;
  imgClass?: string;
}

export interface AboutProps {
  description: string;
  image?: string;
  carouselBaseUrl?: string;
  carouselPrefix?: string;
  carouselImages?: string[];
  techStackTitle?: string;
  techStack?: TechStackItem[];
}

export interface HeaderProps {
  siteLogo: string;
  navLinks: { text: string; href: string }[];
}

import type { SiteConfig, SiteContent } from "../types";

export const SITE_CONFIG: SiteConfig = {
  title: "Kyle Aringo Acuña",
  author: "Kyle Aringo Acuña",
  description:
    "I am a student in Bulacan State University and pursuing BS Information Systems. Currently a 2nd year student.",
  lang: "en",
  siteLogo: "/acuna-kyle.png",
  navLinks: [
    { text: "Leadership", href: "#leadership" },
    { text: "Work", href: "#work-experience" },
    { text: "Projects", href: "#projects" },
    { text: "About", href: "#about" },
  ],
  socialLinks: [
    { text: "Facebook", href: "https://www.facebook.com/giyu.gg/" },
    { text: "X", href: "https://x.com/GiyuGG_" },
    { text: "LinkedIn", href: "https://www.linkedin.com/in/kyleacunaxd/" },
    { text: "Github", href: "https://github.com/giyugg/" },
    { text: "Youtube", href: "https://www.youtube.com/@giyugg_vrnt" },
  ],
  socialImage: "/zen-og.png",
  canonicalURL: "https://astro-zen.vercel.app",
};

export const SITE_CONTENT: SiteContent = {
  hero: {
    name: "Kyle Aringo Acuña",
    specialty: "AWS SBG - BulSU, Associate Executive Secretary",
    summary:
      "2nd-year BS Information Systems student at Bulacan State University. Building web apps, exploring cloud architecture, and managing operations across four campus tech and media organizations.",
    email: "acuna.kyle.bsis@gmail.com",
    image: "/acuna-kyle-longform.png",
  },
  leadershipExperience: [
    {
      company: "AWS Student Builder Group - BulSU",
      companyUrl: "https://www.awssbgbulsu.cloud/team",
      position: "Associate Executive Secretary",
      startDate: "October 2026",
      endDate: "Present",
      summary: [
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
      ],
    },
    {
      company: "BulSU Microsoft Student Community",
      position: "Procurement Officer",
      startDate: "August 2026",
      endDate: "Present",
      summary: [
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
      ],
    },
    {
      company: "CURSOR Publication - Bulacan State University",
      position: "Photojournalist",
      startDate: "August 2025",
      endDate: "Present",
      summary: [
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
      ],
    },
  ],
  workExperience: [
    {
      company: "oneVRNT",
      companyUrl: "https://onevrnt.vercel.app/#talent",
      position: "Founder and Current CEO",
      startDate: "January 2023",
      endDate: "Present",
      summary: [
        "I am known as GiyuGG. I created oneVRNT for us to have a platform where we can show our bondings and moments as a friend group. We are a group of content creators, gamers, and streamers.",
        "Started as a semi-professional Mobile Legends team, and later transitioned into a a group of content creators.",
        "We hosted a tournament on osu! and in the future, we might host tournaments and also sponsor events for other gaming communities and events.",
      ],
    },
    // Reserved for additional work experience:
    // {
    //   company: "Company Name",
    //   companyUrl: "https://example.com",
    //   position: "Your Role",
    //   startDate: "Month YYYY",
    //   endDate: "Present",
    //   summary: [
    //     "Key responsibility or achievement.",
    //   ],
    // },
  ],
  projects: [
    {
      name: "Spotifu Music",
      summary: "A music streaming app that emulates Spotify's core features.",
      linkPreview: "/",
      linkSource: "https://github.com/immois/astro-zen",
      image: "/spotifu.png",
    },
    {
      name: "Shopp App",
      summary: "An e-commerce platform that replicates Shopify's key features.",
      linkPreview: "/",
      linkSource: "https://github.com/immois/astro-zen",
      image: "/shopify-clon.png",
    },
    {
      name: "ClonTagram",
      summary: "A social network that replicates the features of Instagram",
      linkPreview: "/",
      linkSource: "https://github.com/immois/astro-zen",
      image: "/clone-ig.png",
    },
  ],
  about: {
    description:
      "I am a student in Bulacan State University and pursuing BS Information Systems. Currently a 2nd year student.",
    image: "/acuna-kyle-longform.png",
  },
};

// #5755ff

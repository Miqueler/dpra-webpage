import { getRequestConfig } from "next-intl/server";
import { hasLocale } from "next-intl";
import { routing } from "./routing";

import caCommon from "../messages/ca/common.json";
import caAuth from "../messages/ca/auth.json";
import caHome from "../messages/ca/home.json";
import caProjects from "../messages/ca/projects.json";
import caRecruitment from "../messages/ca/recruitment.json";
import caPropaganda from "../messages/ca/propaganda.json";
import caAtzar from "../messages/ca/atzar.json";
import caAdmin from "../messages/ca/admin.json";
import caPrivacy from "../messages/ca/privacy.json";
import caNews from "../messages/ca/news.json";
import caStickers from "../messages/ca/stickers.json";
import caGames from "../messages/ca/games.json";
import caMarket from "../messages/ca/market.json";
import caProposals from "../messages/ca/proposals.json";

import esCommon from "../messages/es/common.json";
import esAuth from "../messages/es/auth.json";
import esHome from "../messages/es/home.json";
import esProjects from "../messages/es/projects.json";
import esRecruitment from "../messages/es/recruitment.json";
import esPropaganda from "../messages/es/propaganda.json";
import esAtzar from "../messages/es/atzar.json";
import esAdmin from "../messages/es/admin.json";
import esPrivacy from "../messages/es/privacy.json";
import esNews from "../messages/es/news.json";
import esStickers from "../messages/es/stickers.json";
import esGames from "../messages/es/games.json";
import esMarket from "../messages/es/market.json";
import esProposals from "../messages/es/proposals.json";

import enCommon from "../messages/en/common.json";
import enAuth from "../messages/en/auth.json";
import enHome from "../messages/en/home.json";
import enProjects from "../messages/en/projects.json";
import enRecruitment from "../messages/en/recruitment.json";
import enPropaganda from "../messages/en/propaganda.json";
import enAtzar from "../messages/en/atzar.json";
import enAdmin from "../messages/en/admin.json";
import enPrivacy from "../messages/en/privacy.json";
import enNews from "../messages/en/news.json";
import enStickers from "../messages/en/stickers.json";
import enGames from "../messages/en/games.json";
import enMarket from "../messages/en/market.json";
import enProposals from "../messages/en/proposals.json";

const messagesByLocale = {
  ca: {
    common: caCommon,
    auth: caAuth,
    home: caHome,
    projects: caProjects,
    recruitment: caRecruitment,
    propaganda: caPropaganda,
    atzar: caAtzar,
    admin: caAdmin,
    privacy: caPrivacy,
    news: caNews,
    stickers: caStickers,
    games: caGames,
    market: caMarket,
    proposals: caProposals,
  },
  es: {
    common: esCommon,
    auth: esAuth,
    home: esHome,
    projects: esProjects,
    recruitment: esRecruitment,
    propaganda: esPropaganda,
    atzar: esAtzar,
    admin: esAdmin,
    privacy: esPrivacy,
    news: esNews,
    stickers: esStickers,
    games: esGames,
    market: esMarket,
    proposals: esProposals,
  },
  en: {
    common: enCommon,
    auth: enAuth,
    home: enHome,
    projects: enProjects,
    recruitment: enRecruitment,
    propaganda: enPropaganda,
    atzar: enAtzar,
    admin: enAdmin,
    privacy: enPrivacy,
    news: enNews,
    stickers: enStickers,
    games: enGames,
    market: enMarket,
    proposals: enProposals,
  },
} as const;

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  return {
    locale,
    messages: messagesByLocale[locale],
  };
});

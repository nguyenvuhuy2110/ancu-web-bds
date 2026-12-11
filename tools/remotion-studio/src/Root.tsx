import React from "react";
import { Composition } from "remotion";
import { HeroBrandFilm } from "./compositions/HeroBrandFilm";
import { PropertyCinemaTour } from "./compositions/PropertyCinemaTour";
import { HERO_BRAND_FILM_PROPS, PROPERTY_TOURS_CATALOG } from "./data/catalog";
import { theme } from "./theme";
import "./fonts.css";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="HeroBrandFilm"
        component={HeroBrandFilm}
        durationInFrames={360}
        fps={theme.layout.fps}
        width={theme.layout.width}
        height={theme.layout.height}
        defaultProps={HERO_BRAND_FILM_PROPS}
      />
      <Composition
        id="PropertyCinemaTour"
        component={PropertyCinemaTour}
        durationInFrames={300}
        fps={theme.layout.fps}
        width={theme.layout.width}
        height={theme.layout.height}
        defaultProps={PROPERTY_TOURS_CATALOG[0]}
      />
    </>
  );
};

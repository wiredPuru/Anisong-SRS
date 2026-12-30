# 173. Halloween and Pastel themes

**From build-plan:** feature 173
**Status:** verified
**Completed:** 2026-12-29

## Goal

Two more looks for the main app, beside Christmas and Midnight.

## Decisions

- Halloween: pumpkin orange on a purple night, with bats, leaves, a dim moon, a pumpkin garland and a witch hat on Kai.
- Pastel: the app's only light theme, pink gingham with clouds, petals, bunting and a bow on Kai. Text uses deep pink and plum so it stays readable; buttons are the pastel itself with dark letters.
- Two more looks were tried and dropped: "Classic" (a 2000s fan site with a summer sky) and "Late Night" (a city at 1 a.m. with a passing train).
- Christmas stays the default. Party pages keep their own themes.
- As with Christmas, the last clip's blurred backdrop shows only in Midnight, since these themes have a sky of their own.
- Drifting shapes stop when the system asks for reduced motion.

## Verification

- Unit tests for the theme list and the script that picks a theme before the first paint; screenshots of every main page in both themes, main pages at phone size, and Christmas and Midnight checked again.

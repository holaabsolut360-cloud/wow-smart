import {
  r as ReactNS,
  h as ReactHooks,
  i as useParams,
  e as useNavigate,
  L as Link,
  j as jsxRuntime,
} from "./react-GMLsTzuQ.js";

const React = {
  ...ReactNS,
  useState: ReactNS.useState,
  useEffect: ReactHooks.useEffect,
  useRef: ReactNS.useRef,
};

export const useState = React.useState;
export const useEffect = React.useEffect;
export const useRef = React.useRef;
export { useParams, useNavigate, Link };
export const jsx = jsxRuntime.jsx;
export const jsxs = jsxRuntime.jsxs;
export const Fragment = jsxRuntime.Fragment;
export default React;

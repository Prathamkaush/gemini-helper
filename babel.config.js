module.exports = function(api) {
  api.cache(true);
  return {
    // Standard Expo preset
    presets: ['babel-preset-expo'],
    // You can add plugins here if needed
  };
};
// Admin pages: if the keyword session expired (the API answers 401), go to
// the login page and come back here afterwards.
(function () {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async function (...args) {
        const response = await originalFetch(...args);
        if (response.status === 401) {
            location.href = `/login.html?next=${encodeURIComponent(location.pathname + location.search + location.hash)}`;
        }
        return response;
    };
})();

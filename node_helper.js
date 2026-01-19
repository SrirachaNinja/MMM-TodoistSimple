/* MMM-TodoistSimple Node Helper
 * Fetches tasks from Todoist REST API v2
 */

const NodeHelper = require("node_helper");

module.exports = NodeHelper.create({
    start: function() {
        console.log("Starting node helper for: " + this.name);
    },

    socketNotificationReceived: function(notification, payload) {
        if (notification === "FETCH_TASKS") {
            this.fetchTasks(payload.accessToken, payload.projectId);
        }
    },

    fetchTasks: async function(accessToken, projectId) {
        const url = `https://api.todoist.com/rest/v2/tasks?project_id=${projectId}`;

        try {
            const response = await fetch(url, {
                method: "GET",
                headers: {
                    "Authorization": `Bearer ${accessToken}`,
                    "Content-Type": "application/json"
                }
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`HTTP ${response.status}: ${errorText}`);
            }

            const tasks = await response.json();

            // Include projectId so each instance can identify its own data
            this.sendSocketNotification("TASKS_RESULT", {
                projectId: projectId,
                tasks: tasks
            });

        } catch (error) {
            console.error("MMM-TodoistSimple: Error fetching tasks:", error.message);
            this.sendSocketNotification("FETCH_ERROR", {
                projectId: projectId,
                error: error.message
            });
        }
    }
});

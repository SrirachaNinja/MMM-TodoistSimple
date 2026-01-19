/* MMM-TodoistSimple
 * A lightweight MagicMirror module for Todoist that respects manual sort order
 * Uses REST API v2 which returns tasks in display order
 */

Module.register("MMM-TodoistSimple", {
    defaults: {
        // Required
        accessToken: "",
        projectId: "",

        // Display
        maximumEntries: 10,
        showDueDate: true,
        showPriority: true,

        // Completed tasks celebration
        showCompleted: true,
        completedDuration: 300000, // 5 minutes in ms
        completedUntilMidnight: false, // Keep completed tasks until midnight

        // Text sizing
        taskFontSize: "1.0em",
        dueDateFontSize: "0.8em",

        // Updates
        updateInterval: 60000, // 1 minute

        // Fade effect
        fade: true,
        fadePoint: 0.25,
        fadeMinimumOpacity: 0.25
    },

    // Track state
    tasks: [],
    previousTaskIds: null,
    completedTasks: [],
    completedSubtasks: {},
    loaded: false,
    error: null,

    start: function() {
        var self = this;
        Log.info("Starting module: " + this.name);

        this.previousTaskIds = new Set();

        if (!this.config.accessToken) {
            this.error = "Missing accessToken in config";
            return;
        }
        if (!this.config.projectId) {
            this.error = "Missing projectId in config";
            return;
        }

        this.fetchTasks();
        setInterval(function() { self.fetchTasks(); }, this.config.updateInterval);

        // Cleanup completed tasks periodically
        setInterval(function() { self.cleanupCompletedTasks(); }, 10000);
    },

    fetchTasks: function() {
        this.sendSocketNotification("FETCH_TASKS", {
            accessToken: this.config.accessToken,
            projectId: this.config.projectId
        });
    },

    socketNotificationReceived: function(notification, payload) {
        if (notification === "TASKS_RESULT") {
            // Only process if this is for our project
            if (payload.projectId !== this.config.projectId) return;

            var tasks = payload.tasks;
            this.detectCompletedTasks(tasks);
            this.tasks = tasks.slice(0, this.config.maximumEntries);
            this.previousTaskIds = new Set();
            for (var i = 0; i < tasks.length; i++) {
                this.previousTaskIds.add(tasks[i].id);
            }
            this.loaded = true;
            this.error = null;
            this.updateDom();
        } else if (notification === "FETCH_ERROR") {
            // Only process if this is for our project
            if (payload.projectId !== this.config.projectId) return;

            this.error = payload.error;
            this.updateDom();
        }
    },

    detectCompletedTasks: function(newTasks) {
        if (!this.config.showCompleted || !this.previousTaskIds || this.previousTaskIds.size === 0) return;

        var newTaskIds = new Set();
        for (var i = 0; i < newTasks.length; i++) {
            newTaskIds.add(newTasks[i].id);
        }

        // Find tasks that were in previous list but not in new list
        var self = this;
        this.previousTaskIds.forEach(function(oldId) {
            if (!newTaskIds.has(oldId)) {
                // Find the task data from our current tasks array
                var completedTask = null;
                for (var j = 0; j < self.tasks.length; j++) {
                    if (self.tasks[j].id === oldId) {
                        completedTask = self.tasks[j];
                        break;
                    }
                }
                // Only add to completed list if it's NOT a subtask
                // Subtasks will be tracked separately
                if (completedTask && !completedTask.parent_id) {
                    self.completedTasks.push({
                        task: completedTask,
                        completedAt: Date.now()
                    });
                } else if (completedTask && completedTask.parent_id) {
                    // Track completed subtasks separately
                    if (!self.completedSubtasks) {
                        self.completedSubtasks = {};
                    }
                    if (!self.completedSubtasks[completedTask.parent_id]) {
                        self.completedSubtasks[completedTask.parent_id] = [];
                    }
                    self.completedSubtasks[completedTask.parent_id].push({
                        task: completedTask,
                        completedAt: Date.now()
                    });
                }
            }
        });
    },

    cleanupCompletedTasks: function() {
        var self = this;
        var now = Date.now();
        var before = this.completedTasks.length;

        this.completedTasks = this.completedTasks.filter(function(ct) {
            if (self.config.completedUntilMidnight) {
                // Keep until midnight: check if completed today
                var completedDate = new Date(ct.completedAt);
                var today = new Date();
                return completedDate.getDate() === today.getDate() &&
                       completedDate.getMonth() === today.getMonth() &&
                       completedDate.getFullYear() === today.getFullYear();
            } else {
                // Use duration-based cleanup
                return (now - ct.completedAt) < self.config.completedDuration;
            }
        });

        // Also cleanup completed subtasks
        var subtasksBefore = JSON.stringify(this.completedSubtasks);
        for (var parentId in this.completedSubtasks) {
            this.completedSubtasks[parentId] = this.completedSubtasks[parentId].filter(function(ct) {
                if (self.config.completedUntilMidnight) {
                    var completedDate = new Date(ct.completedAt);
                    var today = new Date();
                    return completedDate.getDate() === today.getDate() &&
                           completedDate.getMonth() === today.getMonth() &&
                           completedDate.getFullYear() === today.getFullYear();
                } else {
                    return (now - ct.completedAt) < self.config.completedDuration;
                }
            });
            if (this.completedSubtasks[parentId].length === 0) {
                delete this.completedSubtasks[parentId];
            }
        }

        if (this.completedTasks.length !== before || JSON.stringify(this.completedSubtasks) !== subtasksBefore) {
            this.updateDom();
        }
    },

    getDom: function() {
        var self = this;
        var wrapper = document.createElement("div");
        wrapper.className = "todoist-simple";

        if (this.error) {
            wrapper.innerHTML = '<div class="error">Todoist: ' + this.error + '</div>';
            return wrapper;
        }

        if (!this.loaded) {
            wrapper.innerHTML = '<div class="loading dimmed light small">Loading Todoist...</div>';
            return wrapper;
        }

        var allTasks = [];

        // Add completed tasks first (celebration display)
        for (var i = 0; i < this.completedTasks.length; i++) {
            var ct = this.completedTasks[i];
            var completedTask = Object.assign({}, ct.task, { isCompleted: true });
            allTasks.push(completedTask);
        }

        // Organize tasks with subtasks grouped under parents
        var parentTasks = [];
        var subtaskMap = {};

        for (var j = 0; j < this.tasks.length; j++) {
            var task = this.tasks[j];
            if (task.parent_id) {
                // It's a subtask
                if (!subtaskMap[task.parent_id]) {
                    subtaskMap[task.parent_id] = [];
                }
                subtaskMap[task.parent_id].push(task);
            } else {
                // It's a parent task
                parentTasks.push(task);
            }
        }

        // Add parent tasks and their subtasks
        for (var p = 0; p < parentTasks.length; p++) {
            var parent = parentTasks[p];
            var activeParent = Object.assign({}, parent, { isCompleted: false, isSubtask: false });
            allTasks.push(activeParent);

            // Add active subtasks for this parent
            var children = subtaskMap[parent.id];
            if (children) {
                for (var c = 0; c < children.length; c++) {
                    var child = Object.assign({}, children[c], { isCompleted: false, isSubtask: true });
                    allTasks.push(child);
                }
            }

            // Add completed subtasks for this parent (stay under parent, shown as completed)
            var completedChildren = this.completedSubtasks[parent.id];
            if (completedChildren) {
                for (var cc = 0; cc < completedChildren.length; cc++) {
                    var completedChild = Object.assign({}, completedChildren[cc].task, { isCompleted: true, isSubtask: true });
                    allTasks.push(completedChild);
                }
            }
        }

        if (allTasks.length === 0) {
            wrapper.innerHTML = '<div class="dimmed light small">No tasks</div>';
            return wrapper;
        }

        var table = document.createElement("table");
        table.className = "small";

        var totalTasks = allTasks.length;
        var fadeStart = Math.floor(totalTasks * this.config.fadePoint);

        for (var k = 0; k < allTasks.length; k++) {
            var currentTask = allTasks[k];
            var row = document.createElement("tr");
            row.className = "task-row" + (currentTask.isCompleted ? " completed" : "") + (currentTask.isSubtask ? " subtask" : "");

            // Apply fade effect
            if (this.config.fade && k >= fadeStart) {
                var fadeStep = (1 - this.config.fadeMinimumOpacity) / (totalTasks - fadeStart);
                var opacity = 1 - (k - fadeStart) * fadeStep;
                row.style.opacity = Math.max(opacity, this.config.fadeMinimumOpacity);
            }

            // Priority indicator
            if (this.config.showPriority) {
                var priorityCell = document.createElement("td");
                priorityCell.className = "priority priority-" + currentTask.priority;
                priorityCell.innerHTML = currentTask.isCompleted ? "&#10003;" : "&#9679;";
                row.appendChild(priorityCell);
            } else if (currentTask.isCompleted) {
                var checkCell = document.createElement("td");
                checkCell.className = "checkmark";
                checkCell.innerHTML = "&#10003;";
                row.appendChild(checkCell);
            }

            // Task content
            var contentCell = document.createElement("td");
            contentCell.className = "task-content";
            contentCell.style.fontSize = this.config.taskFontSize;
            contentCell.textContent = currentTask.content;
            row.appendChild(contentCell);

            // Due date
            if (this.config.showDueDate && currentTask.due && !currentTask.isCompleted) {
                var dueCell = document.createElement("td");
                dueCell.className = "due-date";
                dueCell.style.fontSize = this.config.dueDateFontSize;

                var formatted = this.formatDueDate(currentTask.due);
                dueCell.textContent = formatted.text;
                dueCell.classList.add(formatted.className);
                row.appendChild(dueCell);
            }

            table.appendChild(row);
        }

        wrapper.appendChild(table);
        return wrapper;
    },

    formatDueDate: function(due) {
        var parts = due.date.split("-"); var dueDate = new Date(parts[0], parts[1] - 1, parts[2]);
        var today = new Date();
        today.setHours(0, 0, 0, 0);

        var tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        var dueDateOnly = new Date(dueDate);
        dueDateOnly.setHours(0, 0, 0, 0);

        var diffDays = Math.floor((dueDateOnly - today) / (1000 * 60 * 60 * 24));

        if (diffDays < 0) {
            return { text: "Overdue", className: "overdue" };
        } else if (diffDays === 0) {
            return { text: "Today", className: "today" };
        } else if (diffDays === 1) {
            return { text: "Tomorrow", className: "tomorrow" };
        } else if (diffDays < 7) {
            var weekday = dueDate.toLocaleDateString("en-US", { weekday: "long" });
            return { text: weekday, className: "this-week" };
        } else {
            var formatted = dueDate.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric"
            });
            return { text: formatted, className: "future" };
        }
    },

    getStyles: function() {
        return ["MMM-TodoistSimple.css"];
    }
});

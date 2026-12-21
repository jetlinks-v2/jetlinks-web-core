<template>
  <div class="calendarContainer" v-if="showCalendar">
    <div class="calenderButton">
      <a-space>
        <a-date-picker
          v-model:value="current"
          :disabled="!!selectable"
          format="YYYY-MM"
          picker="month"
          @change="changeDate"
          valueFormat="YYYY-MM"
        />
        <a-button @click="handleCustomPrev" :disabled="!!selectable"
        >{{ $t('FullCalendar.index.397640-0') }}</a-button
        >
        <a-button @click="handleCustomToday" :disabled="!!selectable"
        >{{ $t('FullCalendar.index.397640-1') }}</a-button
        >
        <a-button @click="handleCustomNext" :disabled="!!selectable"
        >{{ $t('FullCalendar.index.397640-2') }}</a-button
        >
      </a-space>
    </div>
    <a-button v-if="preview" class="skip" type="link" @click="gotoCalendar"
    >{{ $t('FullCalendar.index.397640-3') }}</a-button
    >
    <div class="compareTip" v-if="eventChange">
      {{ $t('FullCalendar.index.397640-4') }}
    </div>
    <div class="compareSave" v-if="eventChange">
      <j-permission-button
        type="primary"
        has-permission="system/Calendar:add"
        @click="saveCalendar" :loading="saving"
        :disabled="!!selectable"
      >{{ $t('FullCalendar.index.397640-5') }}</j-permission-button
      >
    </div>
    <FullCalendar
      ref="calendarEl"
      class="calendar"
      :options="calendarOptions"
    >
      <template v-slot:eventContent="arg">
        <div class="event">
          <div
            class="decoration"
            :style="{ backgroundColor: arg.backgroundColor }"
          ></div>
          <a-tooltip>
            <template #title>{{ arg.event.title }}</template>
            <div class="event-title">{{ arg.event.title }}</div>
          </a-tooltip>
          <a-button
            v-if="!selectable && !preview"
            type="text"
            class="closeBtn"
            @click="() => deleteEvent(arg)"
          >x</a-button
          >
        </div>
      </template>
    </FullCalendar>
    <div
      v-if="selectable && !choiceEnd && showTips"
      class="tips"
      :style="{ top: mouseY + 'px', left: mouseX + 20 + 'px' }"
    >
      {{ choiceStart ? $t('FullCalendar.index.397640-6') : $t('FullCalendar.index.397640-7') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import FullCalendar from '@fullcalendar/vue3'
import { useCalendarEvents, type CalendarEvents } from './useCalendarEvents'

defineOptions({ name: 'FullCalendar' })
const props = withDefaults(defineProps<{ selectable?: boolean | string; preview?: boolean }>(), { selectable: false })
const emit = defineEmits<CalendarEvents>()
const {
  saving, showCalendar, current, mouseY, mouseX, showTips, calendarEl, choiceStart, choiceEnd,
  deleteEvent, eventChange, handleCustomPrev, handleCustomNext, handleCustomToday, saveCalendar,
  calendarOptions, changeDate, gotoCalendar, exposed
} = useCalendarEvents(props, emit)
defineExpose(exposed)
</script>
<style scoped>
:deep(.fc-header-toolbar) {
  background-color: var(--line-strong);
}
.calendarContainer {
  position: relative;
  padding: 2.75rem 1.5rem 0;
  border: 1px solid var(--line);
  border-radius: 0.75rem;
}
.calendarContainer .compareTip {
  position: absolute;
  right: 20%;
  top: 1.6875rem;
  transform: translateX(40%);
}
.calendarContainer .skip {
  position: absolute;
  right: 0;
  top: 1.6875rem;
}
.calendarContainer .compareSave {
  position: absolute;
  right: 0.625rem;
  top: 1.375rem;
}
.calendarContainer .calenderButton {
  position: absolute;
  top: 1.375rem;
}
.calendarContainer .event {
  position: relative;
  height: 2rem;
  padding: 0.375rem;
  color: var(--ink-1);
  display: flex;
}
.calendarContainer .event .closeBtn {
  position: absolute;
  right: 0;
  top: 0;
  color: var(--ink-3);
  display: none;
  font-size: var(--fs-16);
}
.calendarContainer .event:hover .closeBtn {
  display: inline-block;
}
.calendarContainer .decoration {
  width: 0.25rem;
  height: 1rem;
  border-radius: 0.125rem;
  margin: 0.125rem 0.25rem;
  display: inline-block;
}
.calendarContainer .event-title {
  white-space: nowrap;
  /* 不换行 */
  overflow: hidden;
  /* 超出部分隐藏 */
  text-overflow: ellipsis;
  /* 显示省略号 */
  width: calc(100% - 1.875rem);
  font-size: var(--fs-14);
}
:deep(.fc-highlight) {
  background-color: transparent;
}
.tips {
  position: fixed;
  z-index: 99999;
  padding: 0.3125rem 0.625rem;
  background-color: var(--ink-2);
  border-radius: 0.3125rem;
  color: var(--accent-ink);
}
:deep(.fc-theme-standard th) {
  border: none;
}
:deep(.fc-theme-standard td) {
  border: none;
  border-top: 1px solid var(--line);
}
:deep(.fc-theme-standard .fc-scrollgrid) {
  border: none;
}
:deep(.fc) .fc-col-header-cell-cushion {
  color: var(--ink-3);
}
:deep(.fc) th {
  text-align: right;
  color: var(--ink-3);
}
:deep(.fc) table {
  border-collapse: separate;
  border-spacing: 0.3125rem 0;
}
:deep(.fc) .fc-daygrid-day.fc-day-today {
  background-color: transparent;
}
:deep(.fc) .fc-daygrid-day.fc-day-today .fc-daygrid-day-number {
  background-color: var(--accent);
  color: var(--accent-ink);
  border-radius: 50%;
  width: 1.875rem;
  text-align: center;
}
:deep(.fc) .fc-event {
  border: none !important;
}
:deep(.fc) .fc-daygrid-event-harness {
  margin: 0 0.25rem;
  margin-top: 0.25rem !important;
  border-radius: var(--r-2);
}
:deep(.fc) .fc-daygrid-day-frame {
  height: 9.6875rem;
}
:deep(.fc) .fc-daygrid-day-frame .fc-daygrid-day-events {
  max-height: 7.5rem;
  overflow-y: auto;
}
:deep(.fc) .fc-daygrid-day-frame .fc-daygrid-day-events::-webkit-scrollbar-thumb {
  background-color: var(--line);
  /* 滚动条拖动部分颜色 */
  border-radius: var(--r-1);
  /* 滚动条拖动部分圆角 */
}
:deep(.fc) .fc-scroller::-webkit-scrollbar {
  width: 0.3125rem;
  /* 滚动条宽度 */
  background-color: var(--bg);
  /* 滚动条背景色 */
}
:deep(.fc) .fc-scroller::-webkit-scrollbar-thumb {
  background-color: var(--line);
  /* 滚动条拖动部分颜色 */
  border-radius: var(--r-1);
  /* 滚动条拖动部分圆角 */
}
:deep(.fc-scrollgrid-section-body > td) {
  border: none !important;
}
:deep(.fc-daygrid-day-number) {
  color: var(--ink-1);
  font-weight: 600;
}</style>
<style>
.calendarContainer {
  .fc-event {
    background: var(--info-bg) !important;
  }
  .fc-daygrid-day-events {
    &::-webkit-scrollbar {
      width: 0.3125rem; /* 滚动条宽度 */
      background-color: var(--bg); /* 滚动条背景色 */
    }
  }
}

.selectedDate {
  background-color: var(--info-bg) !important;
  .fc-event {
    background: var(--bg) !important;
  }
  .fc-daygrid-day-events {
    &::-webkit-scrollbar {
      width: 0.3125rem; /* 滚动条宽度 */
      background-color: var(--info-bg); /* 滚动条背景色 */
    }
  }
}</style>
